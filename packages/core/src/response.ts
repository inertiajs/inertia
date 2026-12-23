import { isEqual } from 'es-toolkit'
import { get, set } from 'es-toolkit/compat'
import { router } from '.'
import dialog from './dialog'
import { eventHandler } from './eventHandler'
import {
  fireBeforeUpdateEvent,
  fireErrorEvent,
  fireFlashEvent,
  fireHttpExceptionEvent,
  fireLocationEvent,
  firePrefetchedEvent,
  fireSuccessEvent,
} from './events'
import { isFormData } from './formData'
import { history } from './history'
import { interceptors } from './interceptors'
import { parsePage } from './json'
import { page as currentPage } from './page'
import { isPathOrSubPath, partialReloadRequestsProp } from './partialReload'
import Queue from './queue'
import { RequestParams } from './requestParams'
import { SessionStorage } from './sessionStorage'
import { ActiveVisit, ErrorBag, Errors, HttpResponse, Page, PageProps } from './types'
import { hrefToUrl, isSameUrlWithoutHash, isSameUrlWithoutQueryOrHash, setHashIfSameUrl } from './url'

const queue = new Queue<Promise<boolean | void>>()

export class Response {
  protected wasPrefetched = false
  protected processed = false
  protected pageApplied = false

  constructor(
    protected requestParams: RequestParams,
    protected response: HttpResponse,
    protected originatingPage: Page,
    protected optimisticId: number | null = null,
  ) {}

  public static create(
    params: RequestParams,
    response: HttpResponse,
    originatingPage: Page,
    optimisticId: number | null = null,
  ): Response {
    return new Response(params, response, originatingPage, optimisticId)
  }

  public isProcessed(): boolean {
    return this.processed
  }

  public async handlePrefetch() {
    const { method, url } = this.requestParams.all()

    // A QUERY prefetch may carry a different body than the current page, so it's only used once visited
    if (method !== 'query' && isSameUrlWithoutHash(url, window.location)) {
      this.handle()
    }
  }

  public async handle() {
    return queue.add(() => this.process())
  }

  public async process() {
    // A cached response is processed again for every visit that uses it
    this.pageApplied = false

    if (this.requestParams.all().prefetch) {
      this.wasPrefetched = true
      this.requestParams.all().prefetch = false

      this.requestParams.all().onPrefetched(this.response, this.requestParams.all())
      firePrefetchedEvent(this.response, this.requestParams.all())

      return Promise.resolve()
    }

    this.requestParams.runCallbacks()
    this.processed = true

    if (this.requestParams.wasCancelledAtAll()) {
      return
    }

    if (!this.isInertiaResponse()) {
      return this.handleNonInertiaResponse()
    }

    if (this.isHttpException()) {
      const response = {
        ...this.response,
        data: this.getDataFromResponse(this.response.data),
      }

      if (this.requestParams.all().onHttpException(response) === false) {
        return
      }

      if (!fireHttpExceptionEvent(response)) {
        return
      }
    }

    await history.processQueue()

    history.preserveUrl = this.requestParams.all().preserveUrl

    try {
      await this.setPage()

      // A visit that's cancelled before its page is applied reports nothing, but once the page is shown it still does
      if (this.requestParams.wasCancelledAtAll() && !this.pageApplied) {
        return
      }

      const { flash } = currentPage.get()

      if (Object.keys(flash).length > 0 && !this.requestParams.isDeferredPropsRequest()) {
        fireFlashEvent(flash)
        this.requestParams.all().onFlash(flash)
      }

      const errors = currentPage.get().props.errors || {}

      if (Object.keys(errors).length > 0) {
        const scopedErrors = this.getScopedErrors(errors)

        fireErrorEvent(scopedErrors, { page: currentPage.get(), visitId: this.requestParams.all().id })

        return this.requestParams.all().onError(scopedErrors)
      }

      router.flushByCacheTags(this.requestParams.all().invalidateCacheTags || [])

      if (!this.wasPrefetched) {
        // We end up here other than from the prefetch cache, so we assume this response is
        // newer than the cached one and therefore flush the cache.
        router.flush(currentPage.get().url)
      }

      fireSuccessEvent(currentPage.get(), { visitId: this.requestParams.all().id })

      await this.requestParams.all().onSuccess(currentPage.get())
    } finally {
      history.preserveUrl = false
    }
  }

  public mergeParams(params: ActiveVisit) {
    this.requestParams.merge(params)
  }

  public interrupt(): void {
    if (!this.requestParams.wasCancelledAtAll()) {
      this.requestParams.markAsCancelled({ cancelled: false, interrupted: true })
    }
  }

  public getPageResponse(): Page {
    const data = this.getDataFromResponse(this.response.data)

    // Only spread if data is an object (not a string like HTML error pages)
    if (typeof data === 'object') {
      return (this.response.data = { ...data, flash: data.flash ?? {}, rescuedProps: data.rescuedProps ?? [] })
    }

    return (this.response.data = data)
  }

  protected async handleNonInertiaResponse() {
    if (this.isInertiaRedirect()) {
      router.visit(this.getHeader('x-inertia-redirect'), {
        ...this.requestParams.all(),
        method: 'get',
        data: {},
      })

      return
    }

    if (this.isLocationVisit()) {
      const locationUrl = hrefToUrl(this.getHeader('x-inertia-location'))

      setHashIfSameUrl(this.requestParams.all().url, locationUrl)

      return this.locationVisit(locationUrl)
    }

    const response = {
      ...this.response,
      data: this.getDataFromResponse(this.response.data),
    }

    if (this.requestParams.all().onHttpException(response) === false) {
      return
    }

    if (fireHttpExceptionEvent(response)) {
      return dialog.show(response.data)
    }
  }

  protected isInertiaResponse(): boolean {
    return this.hasHeader('x-inertia')
  }

  protected isHttpException(): boolean {
    return this.response.status >= 400
  }

  protected hasStatus(status: number): boolean {
    return this.response.status === status
  }

  protected getHeader(header: string): string {
    return this.response.headers[header]
  }

  protected hasHeader(header: string): boolean {
    return this.getHeader(header) !== undefined
  }

  protected isInertiaRedirect(): boolean {
    return this.hasStatus(409) && this.hasHeader('x-inertia-redirect')
  }

  protected isLocationVisit(): boolean {
    return this.hasStatus(409) && this.hasHeader('x-inertia-location')
  }

  /**
   * @link https://inertiajs.com/redirects#external-redirects
   */
  protected locationVisit(url: URL): boolean | void {
    try {
      if (typeof window === 'undefined') {
        return
      }

      const responseVersion = this.getHeader('x-inertia-version')
      const versionChange = !!responseVersion && responseVersion !== currentPage.get().version

      if (!fireLocationEvent(url, versionChange)) {
        return
      }

      // A version change on a background request only needs to pick up new assets, so we don't
      // force a full-page navigation the user never initiated. The next user-initiated visit
      // hits the same location response and reloads then.
      if (versionChange && this.requestParams.all().async) {
        return
      }

      SessionStorage.set(SessionStorage.locationVisitKey, {
        preserveScroll: this.requestParams.all().preserveScroll === true,
      })

      if (isSameUrlWithoutHash(window.location, url)) {
        window.location.reload()
      } else {
        window.location.href = url.href
      }
    } catch (error) {
      return false
    }
  }

  protected async setPage(): Promise<void> {
    const pageResponse = this.getPageResponse()

    if (!this.shouldSetPage(pageResponse)) {
      return Promise.resolve()
    }

    this.response = await interceptors.processResponse(this.requestParams.all(), this.response)

    // Decided before the URL may be rewritten below, which would make a preserveUrl response look like the current page
    const isForCurrentPage = this.isForCurrentPage(pageResponse)

    this.mergeProps(pageResponse)
    currentPage.mergeOncePropsIntoResponse(pageResponse)

    if (isForCurrentPage) {
      this.preserveOptimisticProps(pageResponse)
    }

    this.preserveEqualProps(pageResponse)

    await this.setRememberedState(pageResponse)

    // The request may have been cancelled while the response was being prepared,
    // for example when the user navigated back or a visit to another page committed
    if (this.requestParams.wasCancelledAtAll()) {
      return
    }

    // A redirect decides where the visit lands, so we compare against the page the server returned
    const currentPageUrl = hrefToUrl(currentPage.get().url)
    const responseUrl = hrefToUrl(pageResponse.url)
    const leavesPage = this.requestParams.leavesPage(currentPageUrl, responseUrl)

    const keepsCurrentUrl = this.keepsCurrentUrl(currentPageUrl, responseUrl)

    this.requestParams.setPreserveOptions(pageResponse)
    this.preserveDeferredProps(pageResponse, currentPageUrl, responseUrl)

    const queryMethodData = this.queryMethodData(pageResponse)

    if (queryMethodData) {
      pageResponse.queryMethodData = queryMethodData
    }

    pageResponse.url = history.preserveUrl || keepsCurrentUrl ? currentPage.get().url : this.pageUrl(pageResponse)

    this.requestParams.all().onBeforeUpdate(pageResponse)
    fireBeforeUpdateEvent(pageResponse)

    const visit = this.requestParams.all()

    return currentPage.set(pageResponse, {
      replace: visit.replace,
      preserveScroll: visit.preserveScroll as boolean,
      preserveState: visit.preserveState as boolean,
      viewTransition: visit.viewTransition,
      cached: visit.cached,
      visitId: visit.id,
      isCancelled: () => this.requestParams.wasCancelledAtAll(),
      onCommit: () => {
        this.pageApplied = true

        if (!isForCurrentPage) {
          currentPage.clearOptimisticState()
        }

        // The page is only left once it's replaced, a dropped visit leaves its requests running
        if (leavesPage) {
          eventHandler.fireInternalEvent('leavePage', currentPageUrl)
        }
      },
    })
  }

  protected queryMethodData(pageResponse: Page): Page['queryMethodData'] {
    const { method, data, url, preserveUrl } = this.requestParams.all()

    // Redirects (e.g. after a failed validation) are followed with GET,
    // so their pages don't carry the QUERY request data.
    const wasRenderedByQuery =
      method === 'query' &&
      !isFormData(data) &&
      isSameUrlWithoutHash(hrefToUrl(pageResponse.url), url) &&
      Object.keys(pageResponse.props.errors ?? {}).length === 0

    if (!wasRenderedByQuery) {
      return undefined
    }

    // Like reload data on a GET page, it becomes part of the page unless the URL is preserved (e.g. infinite scroll).
    return this.requestParams.isQueryMethodReload() && preserveUrl ? currentPage.get().queryMethodData : data
  }

  protected getDataFromResponse(response: any): any {
    if (typeof response !== 'string') {
      return response
    }

    try {
      return parsePage(response)
    } catch (error) {
      return response
    }
  }

  protected shouldSetPage(pageResponse: Page): boolean {
    if (!this.requestParams.all().async) {
      // If the request is sync, we should always set the page
      return true
    }

    if (this.originatingPage.component !== pageResponse.component) {
      // We originated from a component but the response re-directed us,
      // we should respect the redirection and set the page
      return true
    }

    // At this point, if the originating request component is different than the current component,
    // the user has since navigated and we should discard the response
    if (this.originatingPage.component !== currentPage.get().component) {
      return false
    }

    const originatingUrl = hrefToUrl(this.originatingPage.url)
    const currentPageUrl = hrefToUrl(currentPage.get().url)

    // We have the same component, let's double-check the URL
    // If we're no longer on the same path name (e.g. /users/1 -> /users/2), we should not set the page
    return originatingUrl.origin === currentPageUrl.origin && originatingUrl.pathname === currentPageUrl.pathname
  }

  /**
   * A client visit, like the URL updates of <InfiniteScroll>, may change the query string while a reload of the
   * page is in flight. The reload then keeps that URL instead of putting the previous query string back.
   */
  protected keepsCurrentUrl(currentPageUrl: URL, responseUrl: URL): boolean {
    const visit = this.requestParams.all()

    if (!visit.async) {
      return false
    }

    const originatingUrl = hrefToUrl(this.originatingPage.url)

    const reloadsOriginatingPage = isSameUrlWithoutHash(visit.url, originatingUrl)
    const urlChangedSince = !isSameUrlWithoutHash(currentPageUrl, originatingUrl)
    const landsOnCurrentPath = isSameUrlWithoutQueryOrHash(responseUrl, currentPageUrl)

    return reloadsOriginatingPage && urlChangedSince && landsOnCurrentPath
  }

  protected pageUrl(pageResponse: Page) {
    const responseUrl = hrefToUrl(pageResponse.url)

    if (pageResponse.preserveFragment) {
      responseUrl.hash = this.requestParams.all().url.hash
    } else {
      setHashIfSameUrl(this.requestParams.all().url, responseUrl)
    }

    return responseUrl.pathname + responseUrl.search + responseUrl.hash
  }

  /**
   * An async or partial response for the same path refreshes the current page. A full visit to another URL,
   * even one that only changes the query string, loads another page's data.
   */
  protected isForCurrentPage(pageResponse: Page): boolean {
    const currentPageUrl = hrefToUrl(currentPage.get().url)
    const responseUrl = hrefToUrl(pageResponse.url)

    return (
      currentPage.isSameComponentAndPath(pageResponse) && !this.requestParams.leavesPage(currentPageUrl, responseUrl)
    )
  }

  protected preserveOptimisticProps(pageResponse: Page): void {
    if (!router.hasPendingOptimistic() && !this.isStaleOptimisticResponse()) {
      return
    }

    for (const key of Object.keys(pageResponse.props)) {
      if (currentPage.hasBaseline(key)) {
        currentPage.updateBaseline(key, pageResponse.props[key])
        pageResponse.props[key] = currentPage.get().props[key]
      }
    }
  }

  protected isStaleOptimisticResponse(): boolean {
    // An optimistic request that started later has already been confirmed, so these
    // props were read before that write and would roll it back on screen
    return this.optimisticId !== null && currentPage.hasConfirmedOptimisticAfter(this.optimisticId)
  }

  protected preserveDeferredProps(pageResponse: Page, currentUrl: URL, responseUrl: URL): void {
    const visit = this.requestParams.all()
    const previous = currentPage.get()

    if (
      visit.preserveDeferredProps !== true ||
      visit.preserveState !== true ||
      visit.method === 'get' ||
      visit.method === 'query' ||
      this.requestParams.isPartial() ||
      this.response.status < 200 ||
      this.response.status >= 300 ||
      Object.keys(pageResponse.props.errors ?? {}).length > 0 ||
      pageResponse.clearHistory ||
      pageResponse.version !== previous.version ||
      previous.queryMethodData ||
      previous.component !== pageResponse.component ||
      this.originatingPage.component !== previous.component ||
      !isSameUrlWithoutHash(currentUrl, responseUrl) ||
      !isSameUrlWithoutHash(hrefToUrl(this.originatingPage.url), currentUrl)
    ) {
      return
    }

    const retained: PageProps = {}
    const rescued = [...(previous.rescuedProps ?? []), ...(pageResponse.rescuedProps ?? [])]

    for (const prop of Object.values(pageResponse.deferredProps ?? {}).flat()) {
      const value = get(previous.props, prop)

      if (
        value !== undefined &&
        get(pageResponse.props, prop) === undefined &&
        !rescued.some((key) => isPathOrSubPath(prop, key) || isPathOrSubPath(key, prop))
      ) {
        set(retained, prop, value)
      }
    }

    if (Object.keys(retained).length > 0) {
      pageResponse.props = this.deepMergeObjects(retained, pageResponse.props) as Page['props']
    }
  }

  protected preserveEqualProps(pageResponse: Page): void {
    if (pageResponse.component !== currentPage.get().component) {
      return
    }

    const currentPageProps = currentPage.get().props

    Object.entries(pageResponse.props).forEach(([key, value]) => {
      if (isEqual(value, currentPageProps[key])) {
        pageResponse.props[key] = currentPageProps[key]
      }
    })
  }

  protected mergeProps(pageResponse: Page): void {
    if (!this.requestParams.isPartial() || pageResponse.component !== currentPage.get().component) {
      return
    }

    const propsToAppend = pageResponse.mergeProps || []
    const propsToPrepend = pageResponse.prependProps || []
    const propsToDeepMerge = pageResponse.deepMergeProps || []
    const matchPropsOn = pageResponse.matchPropsOn || []

    const mergeProp = (prop: string, shouldAppend: boolean) => {
      const currentProp = get(currentPage.get().props, prop)
      const incomingProp = get(pageResponse.props, prop)

      if (Array.isArray(incomingProp)) {
        const newArray = this.mergeOrMatchItems(
          (currentProp || []) as any[],
          incomingProp,
          prop,
          matchPropsOn,
          shouldAppend,
        )

        set(pageResponse.props, prop, newArray)
      } else if (typeof incomingProp === 'object' && incomingProp !== null) {
        const newObject = {
          ...(currentProp || {}),
          ...incomingProp,
        }

        set(pageResponse.props, prop, newObject)
      }
    }

    propsToAppend.forEach((prop) => mergeProp(prop, true))
    propsToPrepend.forEach((prop) => mergeProp(prop, false))

    propsToDeepMerge.forEach((prop) => {
      const currentProp = get(currentPage.get().props, prop)
      const incomingProp = get(pageResponse.props, prop)

      // Function to recursively merge objects and arrays
      const deepMerge = (target: any, source: any, matchProp: string) => {
        if (Array.isArray(source)) {
          return this.mergeOrMatchItems(target, source, matchProp, matchPropsOn)
        }

        if (typeof source === 'object' && source !== null) {
          // Merge objects by iterating over keys
          return Object.keys(source).reduce(
            (acc, key) => {
              acc[key] = deepMerge(target ? target[key] : undefined, source[key], `${matchProp}.${key}`)
              return acc
            },
            { ...target },
          )
        }

        // If the source is neither an array nor an object, simply return it
        return source
      }

      // Apply the deep merge and update the page response
      set(pageResponse.props, prop, deepMerge(currentProp, incomingProp, prop))
    })

    const nestedTopKeys = new Set(
      [...this.requestParams.all().only, ...this.requestParams.all().except]
        .filter((prop) => prop.includes('.'))
        .map((prop) => prop.split('.')[0]),
    )
    for (const key of nestedTopKeys) {
      const currentValue = currentPage.get().props[key]

      if (this.isObject(currentValue) && this.isObject(pageResponse.props[key])) {
        pageResponse.props[key] = this.deepMergeObjects(currentValue as PageProps, pageResponse.props[key] as PageProps)
      }
    }

    pageResponse.props = { ...currentPage.get().props, ...pageResponse.props }

    if (this.shouldPreserveErrors(pageResponse)) {
      pageResponse.props.errors = currentPage.get().props.errors
    }

    // Preserve the existing scrollProps
    if (currentPage.get().scrollProps) {
      pageResponse.scrollProps = {
        ...(currentPage.get().scrollProps || {}),
        ...(pageResponse.scrollProps || {}),
      }
    }

    // Preserve the existing live props, a partial response only carries the
    // entries for the props it refreshed
    if (currentPage.get().liveProps) {
      pageResponse.liveProps = {
        ...(currentPage.get().liveProps || {}),
        ...(pageResponse.liveProps || {}),
      }
    }

    // Preserve the existing onceProps
    if (currentPage.hasOnceProps()) {
      pageResponse.onceProps = {
        ...(currentPage.get().onceProps || {}),
        ...(pageResponse.onceProps || {}),
      }
    }

    // Preserve flash data on deferred props requests (background fetches that replay
    // the same flash from the initial load), but let regular partial reloads use
    // whatever the server sent (which may be empty, clearing stale flash)
    if (this.requestParams.isDeferredPropsRequest()) {
      pageResponse.flash = { ...currentPage.get().flash }
    }

    const currentOriginalDeferred = currentPage.get().initialDeferredProps
    if (currentOriginalDeferred && Object.keys(currentOriginalDeferred).length > 0) {
      pageResponse.initialDeferredProps = currentOriginalDeferred
    }

    pageResponse.rescuedProps = this.mergeRescuedProps(pageResponse)
  }

  protected mergeRescuedProps(pageResponse: Page): string[] {
    const currentRescued = currentPage.get().rescuedProps ?? []
    const incomingRescued = pageResponse.rescuedProps ?? []

    const newRescued = new Set(
      currentRescued.filter((prop) => !partialReloadRequestsProp(this.requestParams.all(), prop)),
    )

    incomingRescued.forEach((prop) => newRescued.add(prop))

    return Array.from(newRescued)
  }

  /**
   * The Laravel adapter shares validation errors via Inertia::always(), so responses
   * always include errors, even when empty. InfiniteScroll, WhenVisible and deferred
   * prop loading are async and should practically never reset them.
   */
  protected shouldPreserveErrors(pageResponse: Page): boolean {
    if (!this.requestParams.all().preserveErrors) {
      return false
    }

    const currentErrors = currentPage.get().props.errors

    if (!currentErrors || Object.keys(currentErrors).length === 0) {
      return false
    }

    const responseErrors = pageResponse.props.errors

    if (responseErrors && Object.keys(responseErrors).length > 0) {
      return false
    }

    return true
  }

  protected isObject(item: any): boolean {
    return item && typeof item === 'object' && !Array.isArray(item)
  }

  protected deepMergeObjects(target: PageProps, source: PageProps): PageProps {
    const result = { ...target }

    for (const key of Object.keys(source)) {
      const targetValue = target[key]
      const sourceValue = source[key]

      if (this.isObject(targetValue) && this.isObject(sourceValue)) {
        result[key] = this.deepMergeObjects(targetValue as PageProps, sourceValue as PageProps)
      } else {
        result[key] = sourceValue
      }
    }

    return result
  }

  protected mergeOrMatchItems(
    existingItems: any[],
    newItems: any[],
    matchProp: string,
    matchPropsOn: string[],
    shouldAppend = true,
  ) {
    const items = Array.isArray(existingItems) ? existingItems : []

    // Find the matching key for this specific property path
    const matchingKey = matchPropsOn.find((key) => {
      const keyPath = key.split('.').slice(0, -1).join('.')

      return keyPath === matchProp
    })

    // If no matching key is configured, simply concatenate the arrays
    if (!matchingKey) {
      return shouldAppend ? [...items, ...newItems] : [...newItems, ...items]
    }

    // Extract the property name we'll use to match items (e.g., 'id' from 'users.data.id')
    const uniqueProperty = matchingKey.split('.').pop() || ''

    // Create a map of new items by their unique property lookups
    const newItemsMap = new Map()

    newItems.forEach((item) => {
      if (this.hasUniqueProperty(item, uniqueProperty)) {
        newItemsMap.set(item[uniqueProperty], item)
      }
    })

    return shouldAppend
      ? this.appendWithMatching(items, newItems, newItemsMap, uniqueProperty)
      : this.prependWithMatching(items, newItems, newItemsMap, uniqueProperty)
  }

  protected appendWithMatching(
    existingItems: any[],
    newItems: any[],
    newItemsMap: Map<any, any>,
    uniqueProperty: string,
  ): any[] {
    // Update existing items with new values, keep non-matching items
    const updatedExisting = existingItems.map((item) => {
      if (this.hasUniqueProperty(item, uniqueProperty) && newItemsMap.has(item[uniqueProperty])) {
        return newItemsMap.get(item[uniqueProperty])
      }

      return item
    })

    // Filter new items to only include those not already in existing items
    const newItemsToAdd = newItems.filter((item) => {
      if (!this.hasUniqueProperty(item, uniqueProperty)) {
        return true // Always add items without unique property
      }

      return !existingItems.some(
        (existing) =>
          this.hasUniqueProperty(existing, uniqueProperty) && existing[uniqueProperty] === item[uniqueProperty],
      )
    })

    return [...updatedExisting, ...newItemsToAdd]
  }

  protected prependWithMatching(
    existingItems: any[],
    newItems: any[],
    newItemsMap: Map<any, any>,
    uniqueProperty: string,
  ): any[] {
    // Filter existing items, keeping only those not being updated
    const untouchedExisting = existingItems.filter((item) => {
      if (this.hasUniqueProperty(item, uniqueProperty)) {
        return !newItemsMap.has(item[uniqueProperty])
      }

      return true
    })

    return [...newItems, ...untouchedExisting]
  }

  protected hasUniqueProperty(item: any, property: string): boolean {
    return item && typeof item === 'object' && property in item
  }

  protected async setRememberedState(pageResponse: Page): Promise<void> {
    const rememberedState = await history.getState<Page['rememberedState']>(history.rememberedState, {})

    if (
      this.requestParams.all().preserveState &&
      rememberedState &&
      pageResponse.component === currentPage.get().component
    ) {
      pageResponse.rememberedState = rememberedState
    }
  }

  protected getScopedErrors(errors: Errors & ErrorBag): Errors {
    if (!this.requestParams.all().errorBag) {
      return errors
    }

    return errors[this.requestParams.all().errorBag || ''] || {}
  }
}
