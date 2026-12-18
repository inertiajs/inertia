import {
  getScrollableParent,
  InfiniteScrollActionSlotProps,
  InfiniteScrollComponentBaseProps,
  InfiniteScrollRef,
  InfiniteScrollSlotProps,
  ReloadOptions,
  useInfiniteScroll,
  UseInfiniteScrollProps,
} from '@inertiajs/core'
import { createComponent, dynamic, isServer, type ComponentProps, type JSX, type ValidComponent } from '@solidjs/web'
import { createEffect, createMemo, createSignal, flush, For, getOwner, merge, omit, Show, untrack } from 'solid-js'
import { isSolidAccessor } from './isSolidAccessor'
import usePage from './usePage'

export type ElementTarget = string | HTMLElement | (() => HTMLElement | null) | null | undefined

function resolveHTMLElement(value: ElementTarget, fallback: HTMLElement | null): HTMLElement | null {
  if (!value) {
    return fallback
  }

  if (typeof value === 'function') {
    return value() ?? fallback
  }

  if (typeof HTMLElement !== 'undefined' && value instanceof HTMLElement) {
    return value
  }

  if (typeof value === 'string' && typeof document !== 'undefined') {
    return document.querySelector(value) as HTMLElement | null
  }

  return fallback
}

function renderSlot(
  slotContent: JSX.Element | ((props: InfiniteScrollActionSlotProps) => JSX.Element) | undefined,
  slotProps: InfiniteScrollActionSlotProps,
): JSX.Element {
  if (slotContent === undefined || slotContent === null) {
    return null
  }

  return typeof slotContent === 'function' && !isSolidAccessor(slotContent)
    ? (slotContent as (props: InfiniteScrollActionSlotProps) => JSX.Element)(slotProps)
    : (slotContent as JSX.Element)
}

export interface BaseInfiniteScrollProps<T extends ValidComponent = 'div'> extends Omit<
  InfiniteScrollComponentBaseProps,
  'as'
> {
  as?: T
  children?: JSX.Element | ((props: InfiniteScrollSlotProps) => JSX.Element)
  startElement?: ElementTarget
  endElement?: ElementTarget
  itemsElement?: ElementTarget
  previous?: JSX.Element | ((props: InfiniteScrollActionSlotProps) => JSX.Element)
  next?: JSX.Element | ((props: InfiniteScrollActionSlotProps) => JSX.Element)
  loading?: JSX.Element | ((props: InfiniteScrollActionSlotProps) => JSX.Element)
  params?: ReloadOptions
  onlyNext?: boolean
  onlyPrevious?: boolean
  ref?: JSX.Ref<InfiniteScrollRef>
}

export type InfiniteScrollProps<T extends ValidComponent = 'div'> = BaseInfiniteScrollProps<T> &
  Omit<ComponentProps<T>, keyof BaseInfiniteScrollProps<T>>

const INFINITE_SCROLL_OWN_KEYS = [
  'data',
  'buffer',
  'as',
  'manual',
  'manualAfter',
  'preserveUrl',
  'reverse',
  'autoScroll',
  'children',
  'startElement',
  'endElement',
  'itemsElement',
  'previous',
  'next',
  'loading',
  'params',
  'onlyNext',
  'onlyPrevious',
  'ref',
] as const

export default function InfiniteScroll<T extends ValidComponent = 'div'>(props: InfiniteScrollProps<T>): JSX.Element {
  const page = usePage()

  const [startElementFromRef, setStartElementFromRef] = createSignal<HTMLElement | null>(null)
  const [endElementFromRef, setEndElementFromRef] = createSignal<HTMLElement | null>(null)
  const [itemsElementFromRef, setItemsElementFromRef] = createSignal<HTMLElement | null>(null)

  const [loadingPrevious, setLoadingPrevious] = createSignal(false)
  const [loadingNext, setLoadingNext] = createSignal(false)
  const [failedPrevious, setFailedPrevious] = createSignal(false)
  const [failedNext, setFailedNext] = createSignal(false)
  const [requestCount, setRequestCount] = createSignal(0)
  const [hasPreviousPage, setHasPreviousPage] = createSignal(
    untrack(() => !!page.scrollProps?.[props.data]?.previousPage),
  )
  const [hasNextPage, setHasNextPage] = createSignal(untrack(() => !!page.scrollProps?.[props.data]?.nextPage))

  const [infiniteScroll, setInfiniteScroll] = createSignal<UseInfiniteScrollProps | null>(null)

  const [resolvedStartElement, setResolvedStartElement] = createSignal<HTMLElement | null>(null)
  const [resolvedEndElement, setResolvedEndElement] = createSignal<HTMLElement | null>(null)
  const [resolvedItemsElement, setResolvedItemsElement] = createSignal<HTMLElement | null>(null)

  // Resolve element targets post-commit (after DOM insertion & ref assignment) so both
  // CSS selectors like itemsElement="tbody" and plain-let ref getters like () => el
  // see connected DOM nodes, while still tracking reactive signal getters in compute.
  createEffect(
    () => {
      const raw = props.startElement
      const fnResult = typeof raw === 'function' ? raw() : null
      return { raw, fnResult, fallback: startElementFromRef() }
    },
    ({ raw, fnResult, fallback }) => {
      if (isServer) return
      // When a custom `startElement` is provided, `<Show>` unmounts the default trigger
      // div and Solid 2.0 never calls `ref(null)`, so avoid falling back to a detached ref.
      setResolvedStartElement(
        typeof raw === 'function' ? (fnResult ?? untrack(raw) ?? null) : raw ? resolveHTMLElement(raw, null) : fallback,
      )
    },
  )

  createEffect(
    () => {
      const raw = props.endElement
      const fnResult = typeof raw === 'function' ? raw() : null
      return { raw, fnResult, fallback: endElementFromRef() }
    },
    ({ raw, fnResult, fallback }) => {
      if (isServer) return
      // Same detached-ref guard as `startElement` when a custom `endElement` is supplied.
      setResolvedEndElement(
        typeof raw === 'function' ? (fnResult ?? untrack(raw) ?? null) : raw ? resolveHTMLElement(raw, null) : fallback,
      )
    },
  )

  createEffect(
    () => {
      const raw = props.itemsElement
      const fnResult = typeof raw === 'function' ? raw() : null
      return { raw, fnResult, fallback: itemsElementFromRef() }
    },
    ({ raw, fnResult, fallback }) => {
      if (isServer) return
      setResolvedItemsElement(
        typeof raw === 'function'
          ? (fnResult ?? untrack(raw) ?? fallback)
          : raw
            ? resolveHTMLElement(raw, fallback)
            : fallback,
      )
    },
  )

  const scrollableParent = createMemo(() => {
    const itemsEl = resolvedItemsElement()
    return !isServer && itemsEl ? getScrollableParent(itemsEl) : null
  })

  const manualMode = createMemo(() => {
    const manual = props.manual ?? false
    const manualAfter = props.manualAfter ?? 0
    return manual || (manualAfter > 0 && requestCount() >= manualAfter)
  })

  const autoLoad = createMemo(() => !manualMode())

  const scrollToBottom = (parent: HTMLElement | null) => {
    if (isServer) {
      return
    }
    if (parent) {
      parent.scrollTo({
        top: parent.scrollHeight,
        behavior: 'instant',
      })
    } else {
      window.scrollTo({
        top: document.body.scrollHeight,
        behavior: 'instant',
      })
    }
  }

  let callbackProps = untrack(() => ({
    buffer: props.buffer ?? 0,
    onlyNext: props.onlyNext ?? false,
    onlyPrevious: props.onlyPrevious ?? false,
    reverse: props.reverse ?? false,
    autoScroll: props.autoScroll,
    preserveUrl: props.preserveUrl ?? false,
    params: props.params ?? {},
  }))

  createEffect(
    () => ({
      buffer: props.buffer ?? 0,
      onlyNext: props.onlyNext ?? false,
      onlyPrevious: props.onlyPrevious ?? false,
      reverse: props.reverse ?? false,
      autoScroll: props.autoScroll,
      preserveUrl: props.preserveUrl ?? false,
      params: props.params ?? {},
    }),
    (next) => {
      callbackProps = next
    },
  )

  // Main setup effect - recreates only when structural dependencies change
  createEffect(
    () => ({
      data: props.data,
      itemsEl: resolvedItemsElement(),
      startEl: resolvedStartElement(),
      endEl: resolvedEndElement(),
      parent: scrollableParent(),
    }),
    ({ data, itemsEl, startEl, endEl, parent }) => {
      if (isServer || !itemsEl) {
        return
      }

      const syncStateFromDataManager = () => {
        setRequestCount(instance.dataManager.getRequestCount())
        setHasPreviousPage(instance.dataManager.hasPrevious())
        setHasNextPage(instance.dataManager.hasNext())
      }

      const instance = useInfiniteScroll({
        // Data
        getPropName: () => data,
        inReverseMode: () => callbackProps.reverse,
        shouldFetchNext: () => !callbackProps.onlyPrevious,
        shouldFetchPrevious: () => !callbackProps.onlyNext,
        shouldPreserveUrl: () => callbackProps.preserveUrl,
        getReloadOptions: () => callbackProps.params,

        // Elements
        getTriggerMargin: () => callbackProps.buffer,
        getStartElement: () => startEl!,
        getEndElement: () => endEl!,
        getItemsElement: () => itemsEl,
        getScrollableParent: () => parent,

        // Callbacks
        onBeforePreviousRequest: () => {
          setLoadingPrevious(true)
          setFailedPrevious(false)
        },
        onBeforeNextRequest: () => {
          setLoadingNext(true)
          setFailedNext(false)
        },
        // Commit synchronously so the loading indicator is gone before core restores scroll position
        onCompletePreviousRequest: ({ completed, failed }) => {
          setLoadingPrevious(false)
          setFailedPrevious(failed)
          if (completed) {
            syncStateFromDataManager()
          }
          if (!getOwner()) {
            flush()
          }
        },
        onCompleteNextRequest: ({ completed, failed }) => {
          setLoadingNext(false)
          setFailedNext(failed)
          if (completed) {
            syncStateFromDataManager()
          }
          if (!getOwner()) {
            flush()
          }
        },
        onDataReset: () => {
          setFailedPrevious(false)
          setFailedNext(false)
          syncStateFromDataManager()
        },
      })

      setInfiniteScroll(instance)
      const { dataManager, elementManager } = instance
      syncStateFromDataManager()

      elementManager.setupObservers()
      elementManager.processServerLoadedElements(dataManager.getLastLoadedPage())

      return () => {
        instance.flush()
        setInfiniteScroll(null)
        // `instance.flush()` suppresses core's completion callbacks for cancelled
        // in-flight requests, so reset loading flags explicitly on structural teardown.
        setLoadingPrevious(false)
        setLoadingNext(false)
        setFailedPrevious(false)
        setFailedNext(false)
      }
    },
  )

  createEffect(
    () => ({
      auto: autoLoad(),
      onlyNext: props.onlyNext ?? false,
      onlyPrevious: props.onlyPrevious ?? false,
      startEl: resolvedStartElement(),
      endEl: resolvedEndElement(),
      elementManager: infiniteScroll()?.elementManager,
    }),
    ({ auto, elementManager }) => {
      if (!elementManager) {
        return
      }
      if (auto) {
        elementManager.enableTriggers()
      } else {
        elementManager.disableTriggers()
      }
    },
  )

  createEffect(
    () => ({
      itemsEl: resolvedItemsElement(),
      parent: scrollableParent(),
    }),
    ({ itemsEl, parent }) => {
      if (!itemsEl) {
        return
      }
      const shouldAutoScroll = callbackProps.autoScroll !== undefined ? callbackProps.autoScroll : callbackProps.reverse
      if (shouldAutoScroll) {
        scrollToBottom(parent)
      }
    },
  )

  const exposedApi: InfiniteScrollRef = {
    fetchNext: (reloadOptions?: ReloadOptions) => infiniteScroll()?.dataManager.fetchNext(reloadOptions),
    fetchPrevious: (reloadOptions?: ReloadOptions) => infiniteScroll()?.dataManager.fetchPrevious(reloadOptions),
    hasPrevious: () => infiniteScroll()?.dataManager.hasPrevious() ?? false,
    hasNext: () => infiniteScroll()?.dataManager.hasNext() ?? false,
  }

  createEffect(
    () => props.ref,
    (refProp) => {
      const assign = (r: JSX.Ref<InfiniteScrollRef>) => {
        if (typeof r === 'function') {
          r(exposedApi)
        } else if (Array.isArray(r)) {
          r.forEach(assign)
        }
      }
      assign(refProp)
    },
  )

  const headerAutoMode = createMemo(() => autoLoad() && !(props.onlyNext ?? false))
  const footerAutoMode = createMemo(() => autoLoad() && !(props.onlyPrevious ?? false))

  const exposedPrevious: InfiniteScrollActionSlotProps = {
    get loading() {
      return loadingPrevious()
    },
    get loadingPrevious() {
      return loadingPrevious()
    },
    get loadingNext() {
      return loadingNext()
    },
    get failed() {
      return failedPrevious()
    },
    get failedPrevious() {
      return failedPrevious()
    },
    get failedNext() {
      return failedNext()
    },
    get hasPrevious() {
      return hasPreviousPage()
    },
    get hasNext() {
      return hasNextPage()
    },
    get hasMore() {
      return hasPreviousPage()
    },
    get autoMode() {
      return headerAutoMode()
    },
    get manualMode() {
      return !headerAutoMode()
    },
    fetch: () => infiniteScroll()?.dataManager.fetchPrevious(),
  }

  const exposedNext: InfiniteScrollActionSlotProps = {
    get loading() {
      return loadingNext()
    },
    get loadingPrevious() {
      return loadingPrevious()
    },
    get loadingNext() {
      return loadingNext()
    },
    get failed() {
      return failedNext()
    },
    get failedPrevious() {
      return failedPrevious()
    },
    get failedNext() {
      return failedNext()
    },
    get hasPrevious() {
      return hasPreviousPage()
    },
    get hasNext() {
      return hasNextPage()
    },
    get hasMore() {
      return hasNextPage()
    },
    get autoMode() {
      return footerAutoMode()
    },
    get manualMode() {
      return !footerAutoMode()
    },
    fetch: () => infiniteScroll()?.dataManager.fetchNext(),
  }

  const exposedSlot: InfiniteScrollSlotProps = {
    get loading() {
      return loadingPrevious() || loadingNext()
    },
    get loadingPrevious() {
      return loadingPrevious()
    },
    get loadingNext() {
      return loadingNext()
    },
    get failed() {
      return failedPrevious() || failedNext()
    },
    get failedPrevious() {
      return failedPrevious()
    },
    get failedNext() {
      return failedNext()
    },
  }

  const rest = omit(props, ...INFINITE_SCROLL_OWN_KEYS)
  const ItemsTag = dynamic(() => props.as ?? 'div')
  const DivTag = dynamic(() => 'div', { static: true })

  const renderStartTrigger = () =>
    createComponent(Show as any, {
      get when() {
        return !props.startElement
      },
      get children() {
        return createComponent(DivTag as any, {
          ref: (el: HTMLElement) => setStartElementFromRef(el),
          get children() {
            const prevSlot = props.previous
            if (prevSlot !== undefined && prevSlot !== null) {
              return renderSlot(prevSlot, exposedPrevious)
            }
            return loadingPrevious() ? renderSlot(props.loading, exposedPrevious) : null
          },
        })
      },
    })

  const renderItems = () =>
    createComponent(
      ItemsTag as any,
      merge(rest, {
        ref: (el: HTMLElement) => setItemsElementFromRef(el),
        get children() {
          const ch = props.children
          return typeof ch === 'function' && !isSolidAccessor(ch)
            ? (ch as (slot: InfiniteScrollSlotProps) => JSX.Element)(exposedSlot)
            : (ch as JSX.Element)
        },
      }),
    )

  const renderEndTrigger = () =>
    createComponent(Show as any, {
      get when() {
        return !props.endElement
      },
      get children() {
        return createComponent(DivTag as any, {
          ref: (el: HTMLElement) => setEndElementFromRef(el),
          get children() {
            const nextSlot = props.next
            if (nextSlot !== undefined && nextSlot !== null) {
              return renderSlot(nextSlot, exposedNext)
            }
            return loadingNext() ? renderSlot(props.loading, exposedNext) : null
          },
        })
      },
    })

  // Use keyed <For> over stable slot IDs so toggling `reverse` reorders existing DOM nodes
  // in place without unmounting child components or recreating `useInfiniteScroll`.
  const slotOrder = createMemo(() =>
    (props.reverse ?? false) ? (['end', 'items', 'start'] as const) : (['start', 'items', 'end'] as const),
  )

  return createComponent(For as any, {
    get each() {
      return slotOrder()
    },
    children: (slot: 'start' | 'items' | 'end') => {
      if (slot === 'start') return renderStartTrigger()
      if (slot === 'end') return renderEndTrigger()
      return renderItems()
    },
  })
}
