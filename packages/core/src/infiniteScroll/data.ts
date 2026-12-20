import { ActiveVisit, router } from '../index'
import { page as currentPage } from '../page'
import {
  CancelToken,
  HttpExceptionResponse,
  Page,
  PendingVisit,
  ReloadOptions,
  ScrollProp,
  UseInfiniteScrollDataManager,
} from '../types'

const MERGE_INTENT_HEADER = 'X-Inertia-Infinite-Scroll-Merge-Intent'

type Side = 'previous' | 'next'
type ScrollPropPageNames = keyof Pick<ScrollProp, 'previousPage' | 'nextPage'>

type InfiniteScrollState = {
  previousPage: number | string | null
  nextPage: number | string | null
  lastLoadedPage: number | string | null
  requestCount: number
}

export type InfiniteScrollPageIdentifier = string | number | null
export type InfiniteScrollOnCompleteDetails = {
  page: InfiniteScrollPageIdentifier
  completed: boolean
  failed: boolean
}

export const useInfiniteScrollData = (options: {
  getPropName: () => string
  onBeforeUpdate: () => void
  onBeforePreviousRequest: () => void
  onBeforeNextRequest: () => void
  onCompletePreviousRequest: (
    /** @deprecated Use `details.page` instead. The positional `loadedPage` argument will be removed in the next major version. */
    loadedPage: InfiniteScrollPageIdentifier,
    details: InfiniteScrollOnCompleteDetails,
  ) => void
  onCompleteNextRequest: (
    /** @deprecated Use `details.page` instead. The positional `loadedPage` argument will be removed in the next major version. */
    loadedPage: InfiniteScrollPageIdentifier,
    details: InfiniteScrollOnCompleteDetails,
  ) => void
  onReset?: () => void
}): UseInfiniteScrollDataManager => {
  const getScrollPropFromCurrentPage = (): ScrollProp => {
    const scrollProp = currentPage.get().scrollProps?.[options.getPropName()]

    if (scrollProp) {
      return scrollProp
    }

    throw new Error(`The page object does not contain a scroll prop named "${options.getPropName()}".`)
  }

  const state = {
    component: null,
    loading: false,
    previousPage: null,
    nextPage: null,
    lastLoadedPage: null,
    requestCount: 0,
  } as {
    component: string | null
    loading: boolean
  } & InfiniteScrollState

  const resetState = () => {
    const scrollProp = getScrollPropFromCurrentPage()

    state.component = currentPage.get().component
    state.loading = false
    state.previousPage = scrollProp.previousPage
    state.nextPage = scrollProp.nextPage
    state.lastLoadedPage = scrollProp.currentPage
    state.requestCount = 0
  }

  let cancelInFlightRequest: VoidFunction | null = null
  let flushed = false

  const getRememberKey = () => `inertia:infinite-scroll-data:${options.getPropName()}`

  if (typeof window !== 'undefined') {
    resetState()

    const rememberedState = router.restore(getRememberKey()) as InfiniteScrollState | undefined

    if (
      rememberedState &&
      typeof rememberedState === 'object' &&
      rememberedState.lastLoadedPage === getScrollPropFromCurrentPage().currentPage
    ) {
      // Restore remembered state only when it's consistent with the current scroll prop,
      // which ensures back/forward navigation works while direct URL visits reset properly.
      state.previousPage = rememberedState.previousPage
      state.nextPage = rememberedState.nextPage
      state.lastLoadedPage = rememberedState.lastLoadedPage
      state.requestCount = rememberedState.requestCount || 0
    }
  }

  const removeEventListener = router.on('success', (event) => {
    if (state.component === event.detail.page.component && getScrollPropFromCurrentPage().reset) {
      resetState()
      options.onReset?.()
    }
  })

  const getScrollPropKeyForSide = (side: Side): ScrollPropPageNames => {
    return side === 'next' ? 'nextPage' : 'previousPage'
  }

  const findPageToLoad = (side: Side) => {
    const pagePropName = getScrollPropKeyForSide(side)

    return state[pagePropName]
  }

  const syncStateOnSuccess = (side: Side) => {
    const scrollProp = getScrollPropFromCurrentPage()
    const paginationProp = getScrollPropKeyForSide(side)

    state.lastLoadedPage = scrollProp.currentPage
    state[paginationProp] = scrollProp[paginationProp]

    state.requestCount += 1

    // We save the state in the browser history so it can be restored
    // if the user navigates away and then back to the page...
    router.remember(
      {
        previousPage: state.previousPage,
        nextPage: state.nextPage,
        lastLoadedPage: state.lastLoadedPage,
        requestCount: state.requestCount,
      } as InfiniteScrollState,
      getRememberKey(),
    )
  }

  const getPageName = () => getScrollPropFromCurrentPage().pageName
  const getRequestCount = () => state.requestCount

  const fetchPage = (side: Side, reloadOptions: ReloadOptions = {}): void => {
    const page = findPageToLoad(side)

    if (state.loading || page === null) {
      return
    }

    state.loading = true

    let failed = false
    let started = false

    const complete = (completed: boolean) => {
      state.loading = false
      cancelInFlightRequest = null

      if (!flushed) {
        const page = completed ? state.lastLoadedPage : null

        side === 'next'
          ? options.onCompleteNextRequest(page, { page, completed, failed })
          : options.onCompletePreviousRequest(page, { page, completed, failed })
      }
    }

    router.reload({
      preserveErrors: true,
      ...reloadOptions,
      data: { ...(reloadOptions.data || {}), [getPageName()]: page },
      only: [...(reloadOptions.only || []), options.getPropName()],
      preserveUrl: true, // we handle URL updates manually via useInfiniteScrollQueryString()
      headers: {
        [MERGE_INTENT_HEADER]: side === 'previous' ? 'prepend' : 'append',
        ...reloadOptions.headers,
      },
      onCancelToken: (cancelToken: CancelToken) => {
        started = true
        cancelInFlightRequest = cancelToken.cancel
        reloadOptions.onCancelToken?.(cancelToken)
      },
      onBefore: (visit: PendingVisit) => {
        side === 'next' ? options.onBeforeNextRequest() : options.onBeforePreviousRequest()

        return reloadOptions.onBefore?.(visit)
      },
      onBeforeUpdate: (page: Page) => {
        options.onBeforeUpdate()
        reloadOptions.onBeforeUpdate?.(page)
      },
      onHttpException: (response: HttpExceptionResponse) => {
        failed = true

        return reloadOptions.onHttpException?.(response)
      },
      onNetworkError: (error: Error) => {
        failed = true

        return reloadOptions.onNetworkError?.(error)
      },
      onSuccess: (page: Page) => {
        if (flushed) {
          return
        }

        // An Inertia response with an error status may still render the page
        failed = false
        syncStateOnSuccess(side)
        reloadOptions.onSuccess?.(page)
      },
      onFinish: (visit: ActiveVisit) => {
        complete(visit.completed)

        reloadOptions.onFinish?.(visit)
      },
    })

    // A visit that `onBefore` or a `before` listener cancels never starts, and so never finishes
    if (!started) {
      complete(false)
    }
  }

  const getLastLoadedPage = () => state.lastLoadedPage
  const hasPrevious = () => !!state.previousPage
  const hasNext = () => !!state.nextPage
  const fetchPrevious = (reloadOptions?: ReloadOptions): void => fetchPage('previous', reloadOptions)
  const fetchNext = (reloadOptions?: ReloadOptions): void => fetchPage('next', reloadOptions)

  // The router only cancels this request when a visit leaves the page, so we also cancel it on unmount.
  // Its callbacks may still run when the response already arrived, and those should not touch the DOM.
  const flush = () => {
    flushed = true
    removeEventListener()
    cancelInFlightRequest?.()
  }

  return {
    getLastLoadedPage,
    getPageName,
    getRequestCount,
    hasPrevious,
    hasNext,
    fetchNext,
    fetchPrevious,
    removeEventListener,
    flush,
  }
}
