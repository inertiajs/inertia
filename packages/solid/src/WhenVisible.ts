import { ReloadOptions, router } from '@inertiajs/core'
import { createComponent, dynamic, isServer, type JSX, type ValidComponent } from '@solidjs/web'
import { get } from 'es-toolkit/compat'
import { createEffect, createMemo, createSignal, onCleanup, Show, untrack } from 'solid-js'
import { isSolidAccessor } from './isSolidAccessor'
import usePage from './usePage'

export interface WhenVisibleSlotProps {
  readonly fetching: boolean
}

export interface WhenVisibleProps {
  children: JSX.Element | ((props: WhenVisibleSlotProps) => JSX.Element)
  fallback?: JSX.Element | (() => JSX.Element)
  data?: string | string[]
  params?: ReloadOptions
  buffer?: number
  as?: ValidComponent
  always?: boolean
}

export default function WhenVisible(props: WhenVisibleProps): JSX.Element {
  const page = usePage()

  const keys = createMemo(() => {
    const data = props.data
    return data ? (Array.isArray(data) ? data : [data]) : []
  })

  const [loaded, setLoaded] = createSignal(
    untrack(() => {
      const k = keys()
      return k.length > 0 && k.every((key) => get(page.props, key) !== undefined)
    }),
  )
  const [isFetching, setIsFetching] = createSignal(false)
  let elementRef: HTMLElement | null = null
  const [elementVersion, setElementVersion] = createSignal(0)

  let fetching = false

  createEffect(
    () => {
      const k = keys()
      if (k.length === 0) {
        return null
      }
      return k.every((key) => get(page.props, key) !== undefined)
    },
    (allDefined) => {
      if (allDefined !== null) {
        setLoaded(allDefined)
      }
    },
  )

  const getReloadParams = (): Partial<ReloadOptions> => {
    const reloadParams: Partial<ReloadOptions> = { preserveErrors: true, ...props.params }

    if (props.data) {
      reloadParams.only = Array.isArray(props.data) ? props.data : [props.data]
    }

    return reloadParams
  }

  const shouldObserve = createMemo(() => {
    elementVersion()
    return !isServer && Boolean(elementRef) && ((props.always ?? false) || !loaded())
  })

  createEffect(
    () => ({
      observe: shouldObserve(),
      el: (elementVersion(), elementRef),
      always: props.always ?? false,
      buffer: props.buffer ?? 0,
    }),
    ({ observe, el, always, buffer }) => {
      if (!observe || !el) {
        return
      }

      if (typeof IntersectionObserver === 'undefined') {
        return
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (!entries[0]?.isIntersecting) {
            return
          }

          if (fetching) {
            return
          }

          if (!always && untrack(loaded)) {
            return
          }

          fetching = true
          setIsFetching(true)

          const reloadParams = getReloadParams()
          let cancelledByBefore = false
          let reloadDispatched = false
          let reloadFinished = false
          const removeBeforeListener = router.on('before', (event) => {
            if (event.defaultPrevented) {
              cancelledByBefore = true
            }
          })

          try {
            router.reload({
              ...reloadParams,
              onBefore: (e) => {
                const result = reloadParams.onBefore?.(e)
                if (result === false) {
                  cancelledByBefore = true
                }
                return result
              },
              onStart: (e) => {
                // Skip re-arming fetching if `onFinish` already ran via synchronous
                // `onCancelToken` cancellation (`@inertiajs/core` fires `onFinish` before `onStart`).
                if (!reloadFinished && !e?.cancelled && !e?.interrupted) {
                  fetching = true
                  setIsFetching(true)
                }
                reloadParams.onStart?.(e)
              },
              onFinish: (e) => {
                reloadFinished = true
                setLoaded(true)
                fetching = false
                setIsFetching(false)
                reloadParams.onFinish?.(e)

                if (!always) {
                  observer.disconnect()
                }
              },
            })
            reloadDispatched = true
          } finally {
            removeBeforeListener()
            // Reset fetching both on `onBefore` cancellation and on synchronous throws
            // before `router.reload()` dispatches, since `onFinish` will never fire.
            if (cancelledByBefore || !reloadDispatched) {
              fetching = false
              setIsFetching(false)
            }
          }
        },
        {
          rootMargin: `${buffer}px`,
        },
      )

      observer.observe(el)

      return () => {
        observer.disconnect()
      }
    },
  )

  const slotProps: WhenVisibleSlotProps = {
    get fetching() {
      return isFetching()
    },
  }

  const resolveChildren = () => {
    const ch = props.children
    return typeof ch === 'function' && !isSolidAccessor(ch)
      ? (ch as (slot: WhenVisibleSlotProps) => JSX.Element)(slotProps)
      : ch
  }

  const resolveFallback = () => {
    const fb = props.fallback
    if (fb === undefined || fb === null) return null
    return typeof fb === 'function' && !isSolidAccessor(fb) ? (fb as () => JSX.Element)() : fb
  }

  const Wrapper = dynamic(() => props.as ?? 'div')

  return createComponent(Show as any, {
    get when() {
      return (props.always ?? false) || !loaded()
    },
    get fallback() {
      return loaded() ? resolveChildren() : null
    },
    get children() {
      onCleanup(() => {
        elementRef = null
      })
      return createComponent(Wrapper as any, {
        ref: (el: HTMLElement) => {
          elementRef = el
          setElementVersion((v) => v + 1)
        },
        get children() {
          return loaded() ? resolveChildren() : resolveFallback()
        },
      })
    },
  })
}
