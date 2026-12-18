import { isSameUrlWithoutQueryOrHash, partialReloadRequestsSomeProps, router } from '@inertiajs/core'
import { createComponent, isServer, type JSX } from '@solidjs/web'
import { get } from 'es-toolkit/compat'
import { createEffect, createMemo, createSignal, Match, Switch, untrack } from 'solid-js'
import { isSolidAccessor } from './isSolidAccessor'
import usePage from './usePage'

export interface DeferredSlotProps {
  readonly reloading: boolean
}

export interface DeferredProps {
  children: JSX.Element | ((props: DeferredSlotProps) => JSX.Element)
  rescue?: JSX.Element | ((props: DeferredSlotProps) => JSX.Element)
  fallback: JSX.Element | (() => JSX.Element)
  data: string | string[]
}

export default function Deferred(props: DeferredProps): JSX.Element {
  const initialData = untrack(() => props.data)
  if (!initialData) {
    throw new Error('`<Deferred>` requires a `data` prop to be a string or array of strings')
  }

  // Check presence of `fallback` without invoking its JSX getter eagerly
  const fallbackDesc = Object.getOwnPropertyDescriptor(props, 'fallback')
  const hasFallbackProp =
    'fallback' in props && (fallbackDesc ? Boolean(fallbackDesc.get) || fallbackDesc.value !== undefined : true)
  if (!hasFallbackProp) {
    throw new Error('`<Deferred>` requires a `fallback` prop')
  }

  const [reloading, setReloading] = createSignal(false)
  const activeReloads = new Set<object>()
  const page = usePage()

  const keys = createMemo(() => (Array.isArray(props.data) ? props.data : [props.data]))
  const rescuedKeys = createMemo(() => new Set(page.rescuedProps))

  createEffect(
    () => keys(),
    (currentKeys) => {
      if (isServer) {
        return
      }

      const removeStartListener = router.on('start', (e) => {
        const visit = e.detail.visit

        // Skip already-cancelled/interrupted visits: synchronous cancellation in
        // `onCancelToken` fires `finish` before `start` in `@inertiajs/core`.
        if (
          !visit.cancelled &&
          !visit.interrupted &&
          visit.preserveState === true &&
          isSameUrlWithoutQueryOrHash(visit.url, window.location) &&
          partialReloadRequestsSomeProps(visit, currentKeys)
        ) {
          activeReloads.add(visit)
          setReloading(true)
        }
      })

      const removeFinishListener = router.on('finish', (e) => {
        const visit = e.detail.visit

        if (activeReloads.has(visit)) {
          activeReloads.delete(visit)
          setReloading(activeReloads.size > 0)
        }
      })

      return () => {
        removeStartListener()
        removeFinishListener()
        activeReloads.clear()
        setReloading(false)
      }
    },
  )

  const propsAreDefined = createMemo(() => keys().every((key) => get(page.props, key) !== undefined))
  const hasRescuedProps = createMemo(() => keys().some((key) => rescuedKeys().has(key)))

  const slotProps: DeferredSlotProps = {
    get reloading() {
      return reloading()
    },
  }

  return createComponent(Switch, {
    get fallback() {
      if (hasRescuedProps()) {
        const r = props.rescue
        if (r !== undefined && r !== null && r !== false) {
          return typeof r === 'function' && !isSolidAccessor(r)
            ? (r as (slot: DeferredSlotProps) => JSX.Element)(slotProps)
            : (r as JSX.Element)
        }
      }

      const fb = props.fallback
      if (fb === undefined || fb === null) return null
      return typeof fb === 'function' && !isSolidAccessor(fb) ? (fb as () => JSX.Element)() : (fb as JSX.Element)
    },
    get children() {
      return createComponent(Match, {
        get when() {
          return propsAreDefined() && !hasRescuedProps()
        },
        get children() {
          const ch = props.children
          return typeof ch === 'function' && !isSolidAccessor(ch)
            ? (ch as (slot: DeferredSlotProps) => JSX.Element)(slotProps)
            : (ch as JSX.Element)
        },
      })
    },
  })
}
