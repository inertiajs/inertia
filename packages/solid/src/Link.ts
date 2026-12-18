import {
  ActiveVisit,
  isUrlMethodPair,
  LinkComponentBaseProps,
  LinkPrefetchOption,
  mergeDataIntoQueryString,
  Method,
  PendingVisit,
  resolveUrlMethodPairComponent,
  router,
  shouldIntercept,
  shouldNavigate,
  VisitOptions,
} from '@inertiajs/core'
import { createComponent, dynamic, isServer, type ComponentProps, type JSX, type ValidComponent } from '@solidjs/web'
import { createEffect, createMemo, createSignal, merge, omit, onCleanup } from 'solid-js'
import { config } from './config'

const noop = () => undefined

function invokeEventHandler<E extends Event>(handler: unknown, event: E): void {
  if (typeof handler === 'function') {
    handler(event)
  } else if (Array.isArray(handler) && typeof handler[0] === 'function') {
    handler[0](handler[1], event)
  } else if (handler && typeof (handler as EventListenerObject).handleEvent === 'function') {
    ;(handler as EventListenerObject).handleEvent(event)
  }
}

export interface BaseInertiaLinkProps<T extends ValidComponent = 'a'> extends LinkComponentBaseProps {
  as?: T
  onClick?: JSX.EventHandlerUnion<HTMLElement, MouseEvent>
  ref?: JSX.Ref<any>
  children?: JSX.Element
}

export type InertiaLinkProps<T extends ValidComponent = 'a'> = BaseInertiaLinkProps<T> &
  Omit<
    T extends 'a' ? JSX.AnchorHTMLAttributes<HTMLElement> & JSX.ButtonHTMLAttributes<HTMLElement> : ComponentProps<T>,
    keyof BaseInertiaLinkProps<T> | 'type'
  > & {
    type?: JSX.ButtonHTMLAttributes<HTMLButtonElement>['type'] | (string & {})
  }

const LINK_OWN_KEYS = [
  'children',
  'as',
  'data',
  'href',
  'method',
  'preserveScroll',
  'preserveState',
  'preserveUrl',
  'replace',
  'only',
  'except',
  'headers',
  'queryStringArrayFormat',
  'async',
  'onClick',
  'onCancelToken',
  'onBefore',
  'onBeforeUpdate',
  'onStart',
  'onProgress',
  'onFinish',
  'onCancel',
  'onSuccess',
  'onError',
  'onHttpException',
  'onNetworkError',
  'onFlash',
  'onPrefetching',
  'onPrefetched',
  'prefetch',
  'cacheFor',
  'cacheTags',
  'viewTransition',
  'component',
  'instant',
  'pageProps',
  'ref',
] as const

export default function Link<T extends ValidComponent = 'a'>(props: InertiaLinkProps<T>): JSX.Element {
  const [inFlightCount, setInFlightCount] = createSignal(0)
  let hoverTimeout: ReturnType<typeof setTimeout> | undefined

  onCleanup(() => {
    if (hoverTimeout !== undefined) {
      clearTimeout(hoverTimeout)
    }
  })

  const resolvedMethod = createMemo<Method>(() => {
    const href = props.href ?? ''
    if (isUrlMethodPair(href)) {
      return href.method
    }
    return (props.method ?? 'get').toLowerCase() as Method
  })

  const resolvedComponent = createMemo(() => {
    if (props.component) {
      return props.component
    }

    const href = props.href ?? ''
    if (props.instant && isUrlMethodPair(href)) {
      return resolveUrlMethodPairComponent(href)
    }

    return null
  })

  const resolvedAs = createMemo<ValidComponent>(() => {
    const as = props.as ?? 'a'
    if (typeof as !== 'string' || as.toLowerCase() !== 'a') {
      return as
    }

    return resolvedMethod() !== 'get' ? 'button' : 'a'
  })

  const mergeDataArray = createMemo(() => {
    const href = props.href ?? ''
    return mergeDataIntoQueryString(
      resolvedMethod(),
      isUrlMethodPair(href) ? href.url : href,
      props.data ?? {},
      props.queryStringArrayFormat ?? 'brackets',
    )
  })

  const url = createMemo(() => mergeDataArray()[0])
  const resolvedData = createMemo(() => mergeDataArray()[1])

  const getBaseParams = (): VisitOptions => {
    const method = resolvedMethod()
    return {
      data: resolvedData(),
      method,
      preserveScroll: props.preserveScroll ?? false,
      preserveState: props.preserveState ?? method !== 'get',
      preserveUrl: props.preserveUrl ?? false,
      replace: props.replace ?? false,
      only: props.only ?? [],
      except: props.except ?? [],
      headers: props.headers ?? {},
      async: props.async ?? false,
      component: resolvedComponent(),
      pageProps: props.pageProps ?? null,
    }
  }

  const getVisitParams = (): VisitOptions => {
    // Guard against synchronous `onCancelToken` cancellation, where `@inertiajs/core`
    // fires `onFinish` before `onStart` (and never fires `onFinish` again).
    let visitStarted = false
    let visitFinished = false

    return {
      ...getBaseParams(),
      viewTransition: props.viewTransition ?? false,
      onCancelToken: props.onCancelToken ?? noop,
      onBefore: props.onBefore ?? noop,
      onBeforeUpdate: props.onBeforeUpdate ?? noop,
      onStart(visit: PendingVisit) {
        if (!visitStarted && !visitFinished && !visit?.cancelled && !visit?.interrupted) {
          visitStarted = true
          setInFlightCount((count) => count + 1)
        }
        props.onStart?.(visit)
      },
      onProgress: props.onProgress ?? noop,
      onFinish(visit: ActiveVisit) {
        visitFinished = true
        if (visitStarted) {
          visitStarted = false
          setInFlightCount((count) => Math.max(0, count - 1))
        }
        props.onFinish?.(visit)
      },
      onCancel: props.onCancel ?? noop,
      onSuccess: props.onSuccess ?? noop,
      onError: props.onError ?? noop,
      onHttpException: props.onHttpException ?? noop,
      onNetworkError: props.onNetworkError ?? noop,
      onFlash: props.onFlash ?? noop,
    }
  }

  const prefetchModes = createMemo<LinkPrefetchOption[]>(() => {
    const prefetch = props.prefetch ?? false
    if (prefetch === true) {
      return ['hover']
    }
    if (prefetch === false) {
      return []
    }
    if (Array.isArray(prefetch)) {
      return prefetch
    }
    return [prefetch]
  })

  const cacheForValue = createMemo(() => {
    const cacheFor = props.cacheFor ?? 0
    if (cacheFor !== 0) {
      return cacheFor
    }

    const modes = prefetchModes()
    if (modes.length === 1 && modes[0] === 'click') {
      return 0
    }

    return config.get('prefetch.cacheFor')
  })

  const doPrefetch = () => {
    router.prefetch(
      url(),
      {
        ...getBaseParams(),
        onPrefetching: props.onPrefetching ?? noop,
        onPrefetched: props.onPrefetched ?? noop,
      },
      { cacheFor: cacheForValue(), cacheTags: props.cacheTags ?? [] },
    )
  }

  createEffect(
    () => prefetchModes(),
    (modes) => {
      if (isServer) {
        return
      }

      // Cancel any in-flight hover delay timer if hover prefetching is dynamically disabled.
      if (!modes.includes('hover') && hoverTimeout !== undefined) {
        clearTimeout(hoverTimeout)
        hoverTimeout = undefined
      }

      if (!modes.includes('mount')) {
        return
      }

      const timer = setTimeout(() => doPrefetch())
      return () => clearTimeout(timer)
    },
  )

  const handleRegularClick = (event: MouseEvent) => {
    invokeEventHandler(props.onClick, event)

    if (shouldIntercept(event)) {
      event.preventDefault()
      router.visit(url(), getVisitParams())
    }
  }

  // Stable event handlers that branch on prefetchModes() inside the handler body
  const handleClick = (event: MouseEvent) => {
    const modes = prefetchModes()

    if (modes.includes('hover')) {
      clearTimeout(hoverTimeout)
      handleRegularClick(event)
      return
    }

    if (modes.includes('click')) {
      invokeEventHandler(props.onClick, event)
      if (shouldIntercept(event)) {
        event.preventDefault()
      }
      return
    }

    handleRegularClick(event)
  }

  const handleMouseEnter = (event: MouseEvent) => {
    invokeEventHandler((props as any).onMouseEnter, event)

    if (prefetchModes().includes('hover')) {
      clearTimeout(hoverTimeout)
      hoverTimeout = setTimeout(() => {
        hoverTimeout = undefined
        doPrefetch()
      }, config.get('prefetch.hoverDelay'))
    }
  }

  const handleMouseLeave = (event: MouseEvent) => {
    invokeEventHandler((props as any).onMouseLeave, event)

    if (hoverTimeout !== undefined) {
      clearTimeout(hoverTimeout)
      hoverTimeout = undefined
    }
  }

  const handleMouseDown = (event: MouseEvent) => {
    invokeEventHandler((props as any).onMouseDown, event)

    if (prefetchModes().includes('click') && !prefetchModes().includes('hover') && shouldIntercept(event)) {
      event.preventDefault()
      doPrefetch()
    }
  }

  const handleMouseUp = (event: MouseEvent) => {
    invokeEventHandler((props as any).onMouseUp, event)

    if (prefetchModes().includes('click') && !prefetchModes().includes('hover') && shouldIntercept(event)) {
      event.preventDefault()
      router.visit(url(), getVisitParams())
    }
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    invokeEventHandler((props as any).onKeyDown, event)

    if (prefetchModes().includes('click') && !prefetchModes().includes('hover') && shouldNavigate(event)) {
      event.preventDefault()
      doPrefetch()
    }
  }

  const handleKeyUp = (event: KeyboardEvent) => {
    invokeEventHandler((props as any).onKeyUp, event)

    if (prefetchModes().includes('click') && !prefetchModes().includes('hover') && shouldNavigate(event)) {
      event.preventDefault()
      router.visit(url(), getVisitParams())
    }
  }

  const rest = omit(props, ...LINK_OWN_KEYS)
  const Tag = dynamic(() => resolvedAs())

  const elementProps = merge(rest, {
    get type() {
      if (resolvedAs() === 'button') {
        return (rest as any).type ?? 'button'
      }
      return (rest as any).type
    },
    get href() {
      const tag = resolvedAs()
      if (tag === 'a' || typeof tag !== 'string') {
        return url()
      }
      return (rest as any).href
    },
    get ref() {
      return props.ref
    },
    onClick: handleClick,
    onMouseEnter: handleMouseEnter,
    onMouseLeave: handleMouseLeave,
    onMouseDown: handleMouseDown,
    onMouseUp: handleMouseUp,
    onKeyDown: handleKeyDown,
    onKeyUp: handleKeyUp,
    get 'data-loading'() {
      return inFlightCount() > 0 ? '' : undefined
    },
    get children() {
      return props.children
    },
  })

  return createComponent(Tag as any, elementProps)
}
