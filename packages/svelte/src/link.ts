import {
  isUrlMethodPair,
  mergeDataIntoQueryString,
  resolveUrlMethodPairComponent,
  router,
  shouldIntercept,
  shouldNavigate,
  type CacheForOption,
  type CancelToken,
  type GlobalEventsMap,
  type LinkComponentBaseProps,
  type LinkPrefetchOption,
  type Method,
  type VisitOptions,
} from '@inertiajs/core'
import type { ActionReturn } from 'svelte/action'
import { config } from '.'

type ActionEventHandlers = {
  [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void
}

interface ActionElement extends HTMLElement {
  href?: string
}

type ActionParameters = Omit<LinkComponentBaseProps, 'onCancelToken'> & Omit<VisitOptions, keyof LinkComponentBaseProps>

type SelectedEventKeys =
  | 'start'
  | 'progress'
  | 'finish'
  | 'before'
  | 'cancel'
  | 'success'
  | 'error'
  | 'httpException'
  | 'networkError'
  | 'flash'
  | 'prefetching'
  | 'prefetched'
type SelectedGlobalEventsMap = Pick<GlobalEventsMap, SelectedEventKeys>
type ActionAttributes = {
  [K in keyof SelectedGlobalEventsMap as `on:${K}` | `on${K}`]?: (
    event: CustomEvent<SelectedGlobalEventsMap[K]['details']>,
  ) => void
} & {
  'on:cancel-token'?: (event: CustomEvent<CancelToken>) => void
  oncanceltoken?: (event: CustomEvent<CancelToken>) => void
}

function link(
  node: ActionElement,
  initialParams: ActionParameters = {},
): ActionReturn<ActionParameters, ActionAttributes> {
  let inFlightCount = 0
  let hoverTimeout: ReturnType<typeof setTimeout>

  // Variables initialized and controlled by the "update" function
  let prefetchModes: LinkPrefetchOption[] = []
  let cacheForValue: CacheForOption | CacheForOption[]
  let cacheTags: string[] = []
  let method: Method
  let href: string
  let data
  let baseParams: VisitOptions
  let visitParams: VisitOptions

  // Svelte doesn't call "update" when only the href attribute changes (<a {href} use:inertia>), and when it
  // does, it calls it before writing the new attributes, which would overwrite the resolved href (with data
  // merged in). So the link is resolved again whenever the attribute changes.
  let currentParams = initialParams
  let resolvedHref: string | null = null
  const hrefObserver =
    node.tagName !== 'A' || typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => {
          if (node.getAttribute('href') !== resolvedHref) {
            updateAndTrackHref(currentParams)
          }
        })

  const handleClick = (event: MouseEvent) => {
    if (shouldIntercept(event)) {
      event.preventDefault()
      router.visit(href, visitParams)
    }
  }

  const regularEvents: ActionEventHandlers = {
    click: handleClick,
  }

  const prefetchHoverEvents: ActionEventHandlers = {
    mouseenter: () => (hoverTimeout = setTimeout(() => prefetch(), config.get('prefetch.hoverDelay'))),
    mouseleave: () => clearTimeout(hoverTimeout),
    click: (event: MouseEvent) => {
      clearTimeout(hoverTimeout)

      handleClick(event)
    },
  }

  const prefetchClickEvents: ActionEventHandlers = {
    mousedown: (event: MouseEvent) => {
      if (shouldIntercept(event)) {
        event.preventDefault()
        prefetch()
      }
    },
    keydown: (event: KeyboardEvent) => {
      if (shouldNavigate(event)) {
        event.preventDefault()
        prefetch()
      }
    },
    mouseup: (event: MouseEvent) => {
      if (shouldIntercept(event)) {
        event.preventDefault()
        router.visit(href, visitParams)
      }
    },
    keyup: (event: KeyboardEvent) => {
      if (shouldNavigate(event)) {
        event.preventDefault()
        router.visit(href, visitParams)
      }
    },
    click: (event: MouseEvent) => {
      if (shouldIntercept(event)) {
        // Let the mouseup/keyup event handle the visit
        event.preventDefault()
      }
    },
  }

  function update({
    cacheFor = 0,
    prefetch = false,
    cacheTags: cacheTagValues = [],
    viewTransition = false,
    component: componentProp,
    instant = false,
    pageProps: pagePropsProp = null,
    ...params
  }: ActionParameters) {
    prefetchModes = (() => {
      if (prefetch === true) {
        return ['hover']
      }

      if (prefetch === false) {
        return []
      }

      return Array.isArray(prefetch) ? prefetch : [prefetch]
    })()

    cacheForValue = (() => {
      if (cacheFor !== 0) {
        // If they've provided a value, respect it
        return cacheFor
      }

      if (prefetchModes.length === 1 && prefetchModes[0] === 'click') {
        // If they've only provided a prefetch mode of 'click',
        // we should only prefetch for the next request but not keep it around
        return 0
      }

      // Otherwise, default to 30 seconds
      return config.get('prefetch.cacheFor')
    })()

    cacheTags = Array.isArray(cacheTagValues) ? cacheTagValues : [cacheTagValues]

    method = isUrlMethodPair(params.href) ? params.href.method : (params.method?.toLowerCase() as Method) || 'get'
    ;[href, data] = hrefAndData(method, params)

    const resolvedComponent = (() => {
      if (componentProp) {
        return componentProp
      }

      if (instant && isUrlMethodPair(params.href)) {
        return resolveUrlMethodPairComponent(params.href)
      }

      return null
    })()

    if (node.tagName === 'A') {
      node.href = href
    }

    baseParams = {
      data,
      method,
      replace: params.replace || false,
      preserveScroll: params.preserveScroll || false,
      preserveState: params.preserveState ?? method !== 'get',
      preserveUrl: params.preserveUrl || false,
      preserveFragment: params.preserveFragment || false,
      only: params.only || [],
      except: params.except || [],
      headers: params.headers || {},
      async: params.async || false,
      component: resolvedComponent,
      pageProps: pagePropsProp,
    }

    visitParams = {
      ...baseParams,
      viewTransition,
      onStart: (visit) => {
        inFlightCount++
        updateNodeAttributes()
        return dispatchEvent('start', { detail: { visit } })
      },
      onProgress: (progress) => dispatchEvent('progress', { detail: { progress } }),
      onFinish: (visit) => {
        inFlightCount--
        updateNodeAttributes()
        return dispatchEvent('finish', { detail: { visit } })
      },
      onBefore: (visit) => dispatchEvent('before', { cancelable: true, detail: { visit } }),
      onCancel: () => dispatchEvent('cancel'),
      onSuccess: (page) => dispatchEvent('success', { detail: { page } }),
      onError: (errors) => dispatchEvent('error', { detail: { errors } }),
      onHttpException: (response) => dispatchEvent('httpException', { cancelable: true, detail: { response } }),
      onNetworkError: (error) => dispatchEvent('networkError', { cancelable: true, detail: { error } }),
      onFlash: (flash) => dispatchEvent('flash', { detail: { flash } }),
      onCancelToken: (token) => dispatchEvent('cancel-token', { detail: { token } }),
      onPrefetching: (visit) => dispatchEvent('prefetching', { detail: { visit } }),
      onPrefetched: (response, visit) => dispatchEvent('prefetched', { detail: { response, visit } }),
    }

    updateEventListeners()
  }

  function dispatchEvent(type: string, detail = {}) {
    return node.dispatchEvent(new CustomEvent(type, detail))
  }

  function hrefAndData(method: Method, params: ActionParameters) {
    return mergeDataIntoQueryString(
      method,
      isUrlMethodPair(params.href) ? params.href.url : params.href || node.href || '',
      params.data || {},
      params.queryStringArrayFormat || 'brackets',
    )
  }

  function prefetch() {
    router.prefetch(
      href,
      {
        ...baseParams,
        onPrefetching: (visit) => dispatchEvent('prefetching', { detail: { visit } }),
        onPrefetched: (response, visit) => dispatchEvent('prefetched', { detail: { response, visit } }),
      },
      { cacheFor: cacheForValue, cacheTags },
    )
  }

  function updateNodeAttributes() {
    if (inFlightCount > 0) {
      node.setAttribute('data-loading', '')
      return
    }

    node.removeAttribute('data-loading')
  }

  function updateEventListeners() {
    removeEventListeners()

    if (prefetchModes.includes('hover')) {
      addEventListeners(prefetchHoverEvents)
      return
    }

    if (prefetchModes.includes('click')) {
      addEventListeners(prefetchClickEvents)
      return
    }

    addEventListeners(regularEvents)
  }

  function addEventListeners(eventHandlers: ActionEventHandlers) {
    Object.entries(eventHandlers).forEach(([event, handler]) => {
      node.addEventListener(event as keyof HTMLElementEventMap, handler as EventListener)
    })
  }

  function removeEventListeners() {
    ;[prefetchHoverEvents, prefetchClickEvents, regularEvents].forEach((eventHandlers) => {
      Object.entries(eventHandlers).forEach(([event, handler]) => {
        node.removeEventListener(event as keyof HTMLElementEventMap, handler as EventListener)
      })
    })
  }

  function updateAndTrackHref(params: ActionParameters = {}) {
    currentParams = params
    update(params)
    // The href this action wrote to the element, so its own write doesn't resolve the link again
    resolvedHref = node.getAttribute('href')
  }

  function destroy() {
    clearTimeout(hoverTimeout)
    removeEventListeners()
    hrefObserver?.disconnect()
  }

  updateAndTrackHref(initialParams)
  hrefObserver?.observe(node, { attributes: true, attributeFilter: ['href'] })

  // TODO: Confirm is this needs to rerun when "prefetchModes" changes
  if (prefetchModes.includes('mount')) {
    prefetch()
  }

  return { update: updateAndTrackHref, destroy }
}

export default link
