import {
  createHeadManager,
  HeadManagerOnUpdateCallback,
  HeadManagerTitleCallback,
  isPropsObject,
  isPropsObjectOrCallback,
  normalizeLayouts,
  Page,
  PageHandler,
  PageProps,
  resolveServerHead,
  router,
  type ServerHeadOption,
} from '@inertiajs/core'
import { createComponent, isServer, type JSX } from '@solidjs/web'
import {
  $PROXY,
  type ChangeOrigin,
  createMemo,
  createSignal,
  createStore,
  DEV,
  flush,
  getObserver,
  getOwner,
  isHydrating,
  OBSERVE,
  onCleanup,
  onHydrationEnd,
  onSettled,
  reconcile,
  Show,
  snapshot,
  untrack,
} from 'solid-js'
import { cloneFormData } from './cloneFormData'
import HeadContext from './HeadContext'
import { HydrationContext } from './hydration'
import { isSolidAccessor } from './isSolidAccessor'
import { resetLayoutProps, store as layoutPropsStore } from './layoutProps'
import PageContext from './PageContext'
import type {
  LayoutFunction,
  LayoutRenderFunction,
  SolidComponent,
  SolidPage,
  SolidPageHandlerArgs,
  SolidRenderDescriptor,
  SolidRenderHelper,
} from './types'

function shallowEqualRecord(
  prev: Record<string, unknown> | undefined,
  next: Record<string, unknown> | undefined,
): boolean {
  if (prev === next) {
    return true
  }
  if (!prev || !next) {
    return false
  }
  const prevKeys = Object.keys(prev)
  const nextKeys = Object.keys(next)
  if (prevKeys.length !== nextKeys.length) {
    return false
  }
  return prevKeys.every((key) => Object.prototype.hasOwnProperty.call(next, key) && Object.is(prev[key], next[key]))
}

function isComponent(value: unknown): value is SolidComponent {
  return typeof value === 'function'
}

const PAGE_DESCRIPTOR_SENTINEL: SolidComponent = () => null
// Brand internal render descriptors so a 3-arg call like `h(Layout, { component: Icon }, [page])`
// is never misclassified as a 2-arg child descriptor and drops `[page]`.
const RENDER_DESCRIPTOR = Symbol('inertia.renderDescriptor')

type BrandedRenderDescriptor = SolidRenderDescriptor & { [RENDER_DESCRIPTOR]?: true }

const renderHelper: SolidRenderHelper = (
  component: SolidComponent,
  propsOrChildren?: Record<string, any> | SolidRenderDescriptor | SolidRenderDescriptor[],
  maybeChildren?: SolidRenderDescriptor | SolidRenderDescriptor[],
): SolidRenderDescriptor => {
  const isDescriptor = (value: unknown): value is BrandedRenderDescriptor =>
    typeof value === 'object' &&
    value !== null &&
    RENDER_DESCRIPTOR in value &&
    'component' in value &&
    typeof value.component === 'function'

  const normalizeChildren = (
    children: SolidRenderDescriptor | SolidRenderDescriptor[] | undefined,
  ): SolidRenderDescriptor[] => {
    if (!children) {
      return []
    }
    return Array.isArray(children) ? children : [children]
  }

  if (maybeChildren === undefined && (Array.isArray(propsOrChildren) || isDescriptor(propsOrChildren))) {
    const descriptor: BrandedRenderDescriptor = {
      [RENDER_DESCRIPTOR]: true,
      component,
      props: {},
      children: normalizeChildren(propsOrChildren),
    }
    return descriptor
  }

  const descriptor: BrandedRenderDescriptor = {
    [RENDER_DESCRIPTOR]: true,
    component,
    props: propsOrChildren ?? {},
    children: normalizeChildren(maybeChildren),
  }
  return descriptor
}

function flattenRenderDescriptor(
  descriptor: SolidRenderDescriptor | null | undefined,
): ReturnType<typeof normalizeLayouts> {
  const layouts: ReturnType<typeof normalizeLayouts> = []
  let current: SolidRenderDescriptor | undefined = descriptor ?? undefined

  while (current && current.component !== PAGE_DESCRIPTOR_SENTINEL) {
    layouts.push({
      component: current.component,
      props: current.props ?? {},
    })
    current = current.children?.[0]
  }

  return layouts
}

// Classify layout forms purely by arity and `prototype` (never `fn.name` or `fn.toString()`
// regexes): `export default (props) => ...` has `fn.name === 'default'`/`''`, and minifiers
// mangle arrow component names to lowercase.
function isRenderFunction(value: unknown): value is LayoutRenderFunction {
  return typeof value === 'function' && value.length === 2
}

function isArrowLayoutFunction(value: unknown): value is Function {
  return typeof value === 'function' && value.length <= 1 && typeof value.prototype === 'undefined'
}

function isRenderedLayoutOutput(value: unknown, dualArg: unknown): boolean {
  if (value === dualArg) {
    return true
  }

  if (isSolidAccessor(value)) {
    return true
  }

  // On SSR, `@solidjs/web`'s `dynamic()` returns an anonymous 0-arg wrapper function
  // around the internal SSR memo.
  if (isServer && typeof value === 'function' && value.length === 0 && value.name === '') {
    return true
  }

  if (value === null || value === undefined || typeof value !== 'object') {
    return false
  }

  // DOM Node on client
  if (typeof Node !== 'undefined' && value instanceof Node) {
    return true
  }

  // Solid 2.0 SSR node ({ t: ..., $: Symbol(solid.ssrNode) })
  if ('t' in value && '$' in value) {
    return true
  }

  // Solid Fragment / array of elements (distinguished from Layout[] arrays of component functions)
  if (Array.isArray(value) && value.length > 0) {
    return value.some((item) => isRenderedLayoutOutput(item, dualArg))
  }

  return false
}

type HeadManagerInstance = ReturnType<typeof createHeadManager>
type HeadProviderInstance = ReturnType<HeadManagerInstance['createProvider']>

/**
 * Defers creating `@inertiajs/core`'s client `headManager` until Solid hydration finishes so
 * core's immediate 1ms `commit()` debounce cannot strip SSR-rendered `[data-inertia]` tags
 * while `<Head>` components are still waiting for `onHydrationEnd`.
 */
function createHydrationSafeHeadManager(
  titleCallback: (title: string) => string,
  onHeadUpdate: HeadManagerOnUpdateCallback,
  initialServerHead: ReturnType<typeof resolveServerHead>,
): HeadManagerInstance {
  if (isServer || !isHydrating()) {
    return createHeadManager(isServer, titleCallback, onHeadUpdate, initialServerHead)
  }

  let realManager: HeadManagerInstance | null = null
  let latestServerHead: string[] | undefined = initialServerHead
  let disposed = false

  interface PendingProvider {
    elements: string[] | null
    disconnected: boolean
    real: HeadProviderInstance | null
  }

  const pendingProviders: PendingProvider[] = []

  const attachRealManager = () => {
    if (disposed || realManager) {
      return
    }

    realManager = createHeadManager(false, titleCallback, onHeadUpdate, latestServerHead)

    for (const entry of pendingProviders) {
      const realProvider = realManager.createProvider()
      entry.real = realProvider
      if (entry.disconnected) {
        realProvider.disconnect()
      } else if (entry.elements !== null) {
        realProvider.update(entry.elements)
      }
    }
    pendingProviders.length = 0
  }

  onHydrationEnd(attachRealManager)
  onCleanup(() => {
    disposed = true
    pendingProviders.length = 0
  })

  return {
    forceUpdate() {
      realManager?.forceUpdate()
    },
    createProvider(): HeadProviderInstance {
      if (realManager) {
        return realManager.createProvider()
      }

      const entry: PendingProvider = {
        elements: null,
        disconnected: false,
        real: null,
      }
      pendingProviders.push(entry)

      return {
        update(elements: string[]) {
          if (entry.real) {
            entry.real.update(elements)
          } else {
            entry.elements = elements
          }
        },
        disconnect() {
          if (entry.real) {
            entry.real.disconnect()
          } else {
            entry.disconnected = true
          }
        },
        reconnect() {
          if (entry.real) {
            entry.real.reconnect()
          } else {
            entry.disconnected = false
          }
        },
      }
    },
    updateServerHead(serverHead) {
      latestServerHead = serverHead
      realManager?.updateServerHead(serverHead)
    },
  }
}

let pendingInitialSwap: { args: SolidPageHandlerArgs; resolve: () => void } | null = null
let routerIsInitialized = false
const createPendingSwapHandler = (): PageHandler<SolidComponent> => (args) =>
  new Promise<void>((resolve) => {
    // ⚠️ INVARIANT: Keep the returned Promise pending until `onSettled` replays
    // `applySwap` and commits the swapped DOM; resolving immediately lets
    // `InitialVisit.handleBackForward()` run `Scroll.restore()` against stale DOM.
    pendingInitialSwap?.resolve()
    pendingInitialSwap = { args, resolve }
  })
let swapComponent: PageHandler<SolidComponent> = createPendingSwapHandler()

/**
 * Resets module-level router initialization state. Intended for test isolation only.
 * @internal
 */
export function __resetRouterStateForTests(): void {
  pendingInitialSwap?.resolve()
  pendingInitialSwap = null
  routerIsInitialized = false
  swapComponent = createPendingSwapHandler()
}

export interface InertiaAppProps<SharedProps extends PageProps = PageProps> {
  children?: (options: {
    Component: SolidComponent
    props: PageProps
    key: number | null
    renderPage: () => JSX.Element
  }) => JSX.Element
  initialPage: Page<SharedProps>
  initialComponent?: SolidComponent
  resolveComponent?: (name: string, page?: Page) => SolidComponent | Promise<SolidComponent>
  titleCallback?: HeadManagerTitleCallback
  onHeadUpdate?: HeadManagerOnUpdateCallback
  defaultLayout?: (name: string, page: Page) => unknown
  serverHead?: ServerHeadOption
  /** @internal */
  hydrated?: boolean
}

export type InertiaApp<SharedProps extends PageProps = PageProps> = (props: InertiaAppProps<SharedProps>) => JSX.Element

function cloneLayoutSnapshot(snap: {
  shared: Record<string, unknown>
  named: Record<string, Record<string, unknown>>
}) {
  const named: Record<string, Record<string, unknown>> = {}
  for (const key of Object.keys(snap.named)) {
    named[key] = { ...snap.named[key] }
  }
  return { shared: { ...snap.shared }, named }
}

function normalizePage(page: Page): Page {
  const cloned = cloneFormData(page)
  cloned.flash = cloned.flash ?? {}
  return cloned
}

function isReconcilablePlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.isFrozen(value)) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function reconcilePageStore(s: Page, nextPage: Page): void {
  // Reconcile top-level Page fields and `s.props` keys individually so a top-level
  // `props.id` change updates as a primitive instead of triggering Solid's default
  // `'id'`-keyed reconcile to replace the entire `s.props` container and invalidate
  // unchanged sibling prop subscribers.
  for (const key of Object.keys(s) as (keyof Page)[]) {
    if (key !== 'props' && !(key in nextPage)) {
      delete (s as unknown as Record<string, unknown>)[key]
    }
  }
  for (const key of Object.keys(nextPage) as (keyof Page)[]) {
    if (key === 'props') {
      continue
    }
    const cur = s[key]
    const nextVal = nextPage[key]
    // Only reconcile into existing proxies when `nextVal` is also a wrappable plain
    // object or matching array; built-ins (Date, File, Map, Set, RegExp) and frozen
    // objects cannot be reconciled in place and must be assigned directly.
    if (
      typeof cur === 'object' &&
      cur !== null &&
      $PROXY in cur &&
      (Array.isArray(cur) ? Array.isArray(nextVal) : isReconcilablePlainObject(nextVal))
    ) {
      reconcile(nextVal, null)(cur as Record<string, unknown>)
    } else {
      ;(s as unknown as Record<string, unknown>)[key] = nextVal
    }
  }

  const curProps = s.props
  const nextProps = nextPage.props
  for (const key of Object.keys(curProps)) {
    if (!(key in nextProps)) {
      delete curProps[key]
    }
  }
  for (const key of Object.keys(nextProps)) {
    const cur = curProps[key]
    const nextVal = nextProps[key]
    // Preserve Solid's default `'id'` key on nested arrays (e.g. InfiniteScroll) and
    // same-identity plain objects, while assigning non-wrappable objects (Date, File,
    // Map, Set, frozen objects) and changed-id entities directly so `reconcile` never
    // discards a replacement value or throws on mismatched root identity.
    if (
      typeof cur === 'object' &&
      cur !== null &&
      $PROXY in cur &&
      (Array.isArray(cur)
        ? Array.isArray(nextVal)
        : isReconcilablePlainObject(nextVal) &&
          (cur as Record<string, unknown>).id === (nextVal as Record<string, unknown>).id)
    ) {
      reconcile(nextVal)(cur as Record<string, unknown>)
    } else {
      curProps[key] = nextVal
    }
  }
}

function createReactiveProxy<T extends object>(getter: () => T): T {
  const resolveForMeta = () => (getObserver() ? getter() : untrack(getter))
  return new Proxy({} as T, {
    get(_target, prop, receiver) {
      if (prop === $PROXY || typeof prop === 'symbol') {
        return undefined
      }
      return Reflect.get(getter(), prop, receiver)
    },
    has(_target, prop) {
      if (prop === $PROXY) {
        return true
      }
      if (typeof prop === 'symbol') {
        return false
      }
      return Reflect.has(resolveForMeta(), prop)
    },
    ownKeys() {
      return Reflect.ownKeys(resolveForMeta())
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (prop === $PROXY || typeof prop === 'symbol') {
        return undefined
      }
      const desc = Reflect.getOwnPropertyDescriptor(resolveForMeta(), prop)
      if (desc && !desc.configurable) {
        return { ...desc, configurable: true }
      }
      return desc
    },
  })
}

export default function App<SharedProps extends PageProps = PageProps>(
  props: InertiaAppProps<SharedProps>,
): JSX.Element {
  const initialPage = untrack(() => props.initialPage)
  const initialComponent = untrack(() => props.initialComponent)
  const resolveComponent = untrack(() => props.resolveComponent)
  const titleCallback = untrack(() => props.titleCallback)
  const onHeadUpdate = untrack(() => props.onHeadUpdate)
  const defaultLayout = untrack(() => props.defaultLayout)
  const serverHead = untrack(() => props.serverHead)
  const initialHydrated = untrack(() => props.hydrated ?? (!isServer && !isHydrating()))

  let swapKey = 0

  // Box component function in an object because Solid 2.0 treats `createSignal(fn)` as a derived computation.
  const initReactiveState = () => {
    const viewSignal = createSignal<{
      component: SolidComponent | null
      key: number | null
    }>({ component: initialComponent || null, key: null }, DEV ? { name: 'inertia:view' } : undefined)
    const pageStoreTuple = createStore<Page>(normalizePage(initialPage), DEV ? { name: 'inertia:page' } : undefined)
    const hydratedSignal = createSignal(initialHydrated, DEV ? { name: 'inertia:hydrated' } : undefined)
    // Store-backed so dynamic layout prop updates only notify the affected layout/key
    // instead of re-evaluating every layout's prop reads on any change.
    const layoutPropsTuple = createStore<{
      shared: Record<string, unknown>
      named: Record<string, Record<string, unknown>>
    }>(
      isServer ? { shared: {}, named: {} } : cloneLayoutSnapshot(layoutPropsStore.get()),
      DEV ? { name: 'inertia:layoutProps' } : undefined,
    )
    return { viewSignal, pageStoreTuple, hydratedSignal, layoutPropsTuple }
  }

  // Declare the initial navigation frame around initial reactive state creation when
  // Solid's observe layer is active (folded out in production where `OBSERVE` is undefined).
  const {
    viewSignal: [currentView, setCurrentView],
    pageStoreTuple: [pageStore, setPageStore],
    hydratedSignal: [hydrated, setHydrated],
    layoutPropsTuple: [dynamicLayoutProps, setDynamicLayoutProps],
  } = !isServer && OBSERVE
    ? OBSERVE.attribution.withOrigin(
        { kind: 'navigation', name: initialPage.component, to: initialPage.url, initial: true },
        initReactiveState,
      )
    : initReactiveState()

  const syncDynamicLayoutProps = () => {
    const nextSnapshot = cloneLayoutSnapshot(layoutPropsStore.get())
    setDynamicLayoutProps((s) => {
      reconcile(nextSnapshot, null)(s)
    })
  }

  const headManager = createHydrationSafeHeadManager(
    (title: string) =>
      titleCallback
        ? titleCallback(
            title,
            untrack(() => snapshot(pageStore) as Page),
          )
        : title,
    onHeadUpdate || (() => {}),
    resolveServerHead(initialPage, serverHead),
  )

  if (!isServer && !routerIsInitialized) {
    router.init<SolidComponent>({
      initialPage,
      resolveComponent: resolveComponent!,
      swapComponent: async (args) => swapComponent(args),
      onFlash: (flash) => {
        const nextFlash = cloneFormData(flash ?? {})
        setPageStore((s) => {
          if (s.flash && typeof s.flash === 'object') {
            // Pass `null` key so a changing top-level `id` in flash data reconciles in place.
            reconcile(nextFlash, null)(s.flash)
          } else {
            s.flash = nextFlash
          }
        })
      },
    })

    routerIsInitialized = true
    onCleanup(() => {
      routerIsInitialized = false
      // Resolve any queued pre-mount swap if App unmounts before `onSettled` runs.
      pendingInitialSwap?.resolve()
      pendingInitialSwap = null
    })
  }

  onSettled(() => {
    setHydrated(true)

    syncDynamicLayoutProps()

    const unsubscribeLayoutProps = layoutPropsStore.subscribe(() => {
      if (getOwner()) {
        queueMicrotask(syncDynamicLayoutProps)
      } else {
        syncDynamicLayoutProps()
      }
    })

    // Capture the triggering interaction origin when a visit starts so async
    // navigation swaps attribute reactive writes back to the initiating user action.
    // Match `finish` against the captured visit so an overlapping cancelled visit
    // does not wipe a newer visit's origin.
    let pendingNavOrigin: { visit: unknown; at: number; interaction: ChangeOrigin | undefined } | null = null
    const observe = OBSERVE
    const removeStartListener = observe
      ? router.on('start', (event) => {
          pendingNavOrigin = {
            visit: event.detail.visit,
            at: performance.now(),
            interaction: observe.attribution.currentOrigin(),
          }
        })
      : null
    const removeFinishListener = observe
      ? router.on('finish', (event) => {
          if (pendingNavOrigin?.visit === event.detail.visit) {
            pendingNavOrigin = null
          }
        })
      : null

    const applySwap = ({ component, page, preserveState, initialRender }: SolidPageHandlerArgs) => {
      if (initialRender) {
        return
      }

      const doWrites = () => {
        if (!preserveState) {
          resetLayoutProps()
          syncDynamicLayoutProps()
        }

        const nextPage = normalizePage(page)
        setPageStore((s) => {
          reconcilePageStore(s, nextPage)
        })
        setCurrentView((prev) => ({
          component,
          key: preserveState ? prev.key : ++swapKey,
        }))
      }

      if (observe) {
        const prevUrl = untrack(() => pageStore.url)
        const captured = pendingNavOrigin
        pendingNavOrigin = null
        observe.attribution.withOrigin(
          {
            kind: 'navigation',
            name: page.component,
            to: page.url,
            from: prevUrl,
            ...(captured ? { at: captured.at, interaction: captured.interaction } : {}),
          },
          doWrites,
        )
      } else {
        doWrites()
      }
    }

    swapComponent = async (args: SolidPageHandlerArgs) => {
      applySwap(args)
      if (!getOwner()) {
        flush()
      }
    }

    if (pendingInitialSwap) {
      const { args, resolve } = pendingInitialSwap
      pendingInitialSwap = null
      // Writes inside onSettled are processed in the current flush continuation; do not call flush() here.
      applySwap(args)
      // Resolve after the current flush continuation commits the swapped DOM.
      queueMicrotask(resolve)
    }

    const syncServerHead = (event: { detail: { page: Page } }) => {
      headManager.updateServerHead(resolveServerHead(event.detail.page, serverHead))
    }

    const removeNavigateListener = router.on('navigate', syncServerHead)
    const removeClientVisitListener = router.on('clientVisit', syncServerHead)

    return () => {
      unsubscribeLayoutProps()
      removeStartListener?.()
      removeFinishListener?.()
      removeNavigateListener()
      removeClientVisitListener()
      swapComponent = createPendingSwapHandler()
    }
  })

  const hydrationState = {
    get hydrated() {
      return hydrated()
    },
  }

  // Rendered inside HydrationContext -> HeadContext -> PageContext so layouts
  // and page components all inherit Inertia's reactive contexts.
  function AppContent(): JSX.Element {
    const pageIdentity = createMemo(
      () => {
        const view = currentView()
        return view.component ? { component: view.component, key: view.key } : null
      },
      {
        equals: (a, b) => a?.component === b?.component && a?.key === b?.key,
      },
    )

    // Delegates directly to the fine-grained `pageStore.props` proxy so each prop
    // read subscribes only to its own key.
    const pagePropsProxy = createReactiveProxy<PageProps>(() => pageStore.props)

    const renderPageNode = (): JSX.Element =>
      createComponent(Show as any, {
        get when() {
          return pageIdentity()
        },
        keyed: true,
        children: (identity: { component: SolidComponent; key: number | null }) =>
          createComponent(identity.component, pagePropsProxy),
      })

    const customChildren = untrack(() => props.children)

    // Build layout memos lazily inside renderResolvedPage() so custom children callbacks
    // that render Component directly without calling renderPage() never eagerly evaluate layouts.
    const renderResolvedPage = (): JSX.Element => {
      const resolveLayoutList = (rawLayoutValue: unknown, fromCallback = false) => {
        let effectiveLayout: unknown
        let callbackProps: Record<string, unknown> | null = null

        if (fromCallback) {
          if (isPropsObjectOrCallback(rawLayoutValue, isComponent)) {
            effectiveLayout = defaultLayout?.(pageStore.component, pageStore)
            callbackProps = rawLayoutValue as unknown as Record<string, unknown>
          } else {
            // LayoutCallback returning null/undefined/false explicitly opts out of defaultLayout
            effectiveLayout = rawLayoutValue
          }
        } else if (isPropsObject(rawLayoutValue, isComponent)) {
          effectiveLayout = defaultLayout?.(pageStore.component, pageStore)
          callbackProps = rawLayoutValue as unknown as Record<string, unknown>
        } else {
          effectiveLayout = rawLayoutValue ?? defaultLayout?.(pageStore.component, pageStore)
        }

        let layouts = normalizeLayouts(effectiveLayout, isComponent)

        if (callbackProps) {
          layouts = layouts.map((l) => ({ ...l, props: { ...l.props, ...callbackProps } }))
        }

        return layouts
      }

      // Track the currently mounted outer layout across the static (`renderNestedLayoutFrom`)
      // and arrow (`arrowEvalMemo`) branches so an arrow-function persistent layout stays
      // mounted when navigating between `Page.layout = ArrowLayout` and `[ArrowLayout, ...]`.
      let activeStaticOuterLayout: SolidComponent | null = null
      let activeArrowOuterLayout: Function | null = null

      const resolveNonArrowLayouts = (Component: SolidComponent | null) => {
        if (!Component) {
          return [] as ReturnType<typeof normalizeLayouts>
        }
        if (isRenderFunction(Component.layout)) {
          const pageDescriptor: BrandedRenderDescriptor = {
            [RENDER_DESCRIPTOR]: true,
            component: PAGE_DESCRIPTOR_SENTINEL,
          }
          return flattenRenderDescriptor(Component.layout(renderHelper, pageDescriptor))
        }
        return resolveLayoutList(Component.layout)
      }

      // Reconcile nested layouts per level so shared outer persistent layouts stay mounted
      // when inner layouts change, while establishing Solid Context providers top-down.
      const renderNestedLayoutFrom = (
        layoutsAccessor: () => ReturnType<typeof normalizeLayouts>,
        index: number,
        trackOuterStatic = true,
      ): JSX.Element => {
        const layoutComponentAt = createMemo(
          () => (layoutsAccessor()[index]?.component as SolidComponent | undefined) ?? null,
        )

        return createComponent(Show as any, {
          get when() {
            return layoutComponentAt()
          },
          keyed: true,
          get fallback() {
            return renderPageNode()
          },
          children: (LayoutComp: SolidComponent) => {
            if (trackOuterStatic && index === 0) {
              activeStaticOuterLayout = LayoutComp
              onCleanup(() => {
                if (activeStaticOuterLayout === LayoutComp) {
                  activeStaticOuterLayout = null
                }
              })
            }
            let cachedChildren: JSX.Element | undefined
            let hasCachedChildren = false
            const getNestedChildren = (): JSX.Element => {
              if (!hasCachedChildren) {
                hasCachedChildren = true
                cachedChildren = renderNestedLayoutFrom(layoutsAccessor, index + 1, trackOuterStatic)
                if (getOwner()) {
                  onCleanup(() => {
                    hasCachedChildren = false
                    cachedChildren = undefined
                  })
                }
              }
              return cachedChildren
            }

            // Memoize each layout's `name` and static `props` with shallow equality so
            // reading `pageStore.props` through `layoutPropsProxy` does not subscribe to
            // `layoutsAccessor()` array identity changes on reloads with unchanged props.
            const layoutName = createMemo(() => layoutsAccessor()[index]?.name)
            const layoutStaticProps = createMemo(() => layoutsAccessor()[index]?.props, {
              equals: shallowEqualRecord,
            })

            // Layered property lookup avoids per-read object spreading and preserves
            // fine-grained per-key tracking on `pageStore.props`.
            const findSourceForKey = (prop: string | symbol): Record<string | symbol, unknown> | null => {
              if (typeof prop === 'symbol') {
                return null
              }
              const name = layoutName()

              if (name) {
                const namedProps = dynamicLayoutProps.named[name]
                if (namedProps && prop in namedProps) {
                  return namedProps
                }
              }

              if (prop in dynamicLayoutProps.shared) {
                return dynamicLayoutProps.shared
              }

              const staticProps = layoutStaticProps()
              if (staticProps && prop in staticProps) {
                return staticProps
              }

              if (prop in pageStore.props) {
                return pageStore.props as unknown as Record<string | symbol, unknown>
              }

              return null
            }

            // Wrap a plain object (not a Function, which Solid's `merge()`/`omit()` invoke as an
            // accessor), short-circuit `$PROXY`, and guard `has`/`getOwnPropertyDescriptor` with
            // `getObserver()` so `isStatic(merge(...))` / `omit(...)` emit zero `STRICT_READ_UNTRACKED` warnings.
            const layoutPropsProxy = new Proxy({} as Record<string, unknown>, {
              get(_target, prop, receiver) {
                if (prop === $PROXY) {
                  return undefined
                }
                if (prop === 'children') {
                  return getNestedChildren()
                }
                const source = findSourceForKey(prop)
                return source ? Reflect.get(source, prop, receiver) : undefined
              },
              has(_target, prop) {
                if (prop === $PROXY || prop === 'children') {
                  return true
                }
                return (getObserver() ? findSourceForKey(prop) : untrack(() => findSourceForKey(prop))) !== null
              },
              ownKeys() {
                const readOwnKeys = () => {
                  const name = layoutName()
                  const staticProps = layoutStaticProps()
                  const keys = new Set<string | symbol>(['children'])

                  for (const k of Reflect.ownKeys(pageStore.props)) keys.add(k)
                  if (staticProps) {
                    for (const k of Reflect.ownKeys(staticProps)) keys.add(k)
                  }
                  for (const k of Reflect.ownKeys(dynamicLayoutProps.shared)) keys.add(k)
                  if (name && dynamicLayoutProps.named[name]) {
                    for (const k of Reflect.ownKeys(dynamicLayoutProps.named[name])) keys.add(k)
                  }

                  return Array.from(keys)
                }
                return getObserver() ? readOwnKeys() : untrack(readOwnKeys)
              },
              getOwnPropertyDescriptor(_target, prop) {
                if (prop === $PROXY) {
                  return undefined
                }
                if (prop === 'children') {
                  return {
                    enumerable: true,
                    configurable: true,
                    get: getNestedChildren,
                  }
                }
                const source = getObserver() ? findSourceForKey(prop) : untrack(() => findSourceForKey(prop))
                if (!source) {
                  return undefined
                }
                const desc = Reflect.getOwnPropertyDescriptor(source, prop)
                if (desc && !desc.configurable) {
                  return { ...desc, configurable: true }
                }
                return desc
              },
            })

            return createComponent(LayoutComp, layoutPropsProxy)
          },
        })
      }

      const arrowLayoutMemo = createMemo<Function | null>(() => {
        const Component = currentView().component
        const layoutValue = Component?.layout
        if (isArrowLayoutFunction(layoutValue)) {
          // Stay in `renderNestedLayoutFrom` if this arrow layout is already mounted there
          // (e.g. navigating from `PageB.layout = [ArrowLayout, SubLayout]` to `PageA.layout = ArrowLayout`).
          if (activeStaticOuterLayout === layoutValue) {
            return null
          }
          if (defaultLayout) {
            const def = untrack(() => defaultLayout(pageStore.component, pageStore))
            if (normalizeLayouts(def, isComponent).some((l) => l.component === layoutValue)) {
              return null
            }
          }
          return layoutValue
        }
        // Stay in `arrowEvalMemo` if the next page's outer layout matches the already-mounted
        // arrow layout (e.g. `PageA.layout = ArrowLayout` -> `PageB.layout = [ArrowLayout, SubLayout]`),
        // so the outer layout instance and its local state are preserved without remounting.
        if (activeArrowOuterLayout && Component) {
          const nextLayouts = untrack(() => resolveNonArrowLayouts(Component))
          if (nextLayouts[0]?.component === activeArrowOuterLayout) {
            return activeArrowOuterLayout
          }
        }
        return null
      })

      const arrowOuterLayoutEntry = createMemo(() => {
        const arrowFn = arrowLayoutMemo()
        const Component = currentView().component
        if (!arrowFn || !Component || isArrowLayoutFunction(Component.layout)) {
          return null
        }
        const layouts = resolveNonArrowLayouts(Component)
        return layouts[0]?.component === arrowFn ? layouts[0] : null
      })

      const arrowNestedLayoutsMemo = createMemo(() => {
        const arrowFn = arrowLayoutMemo()
        const Component = currentView().component
        if (!arrowFn || !Component || isArrowLayoutFunction(Component.layout)) {
          return [] as ReturnType<typeof normalizeLayouts>
        }
        const layouts = resolveNonArrowLayouts(Component)
        return layouts[0]?.component === arrowFn ? layouts.slice(1) : []
      })

      // Evaluate arrow layouts with <= 1 parameter once per function identity inside a
      // memo so LayoutCallbacks feed into the same persistent renderNestedLayoutFrom
      // tree as static layouts (preserving outer/default layouts across navigations),
      // while LayoutFunctions render their returned JSX directly.
      const arrowEvalMemo = createMemo<
        { kind: 'static' } | { kind: 'callback'; fn: Function } | { kind: 'jsx'; node: JSX.Element }
      >(() => {
        const arrowFn = arrowLayoutMemo()
        if (!arrowFn) {
          return { kind: 'static' }
        }

        let cachedPage: JSX.Element | undefined
        let hasCachedPage = false
        const getLazyPage = (): JSX.Element => {
          if (!hasCachedPage) {
            hasCachedPage = true
            // Delegate to `arrowNestedLayoutsMemo` so inner nested layouts mount beneath
            // the preserved outer arrow layout without remounting it.
            cachedPage = renderNestedLayoutFrom(arrowNestedLayoutsMemo, 0, false)
            if (getOwner()) {
              onCleanup(() => {
                hasCachedPage = false
                cachedPage = undefined
              })
            }
          }
          return cachedPage
        }

        const arrowOuterLayoutName = createMemo(() => arrowOuterLayoutEntry()?.name)
        const arrowOuterLayoutStaticProps = createMemo(() => arrowOuterLayoutEntry()?.props, {
          equals: shallowEqualRecord,
        })

        const findDualSource = (prop: string | symbol): Record<string | symbol, unknown> | null => {
          if (typeof prop === 'symbol') {
            return null
          }
          const name = arrowOuterLayoutName()
          if (name) {
            const namedProps = dynamicLayoutProps.named[name]
            if (namedProps && prop in namedProps) {
              return namedProps
            }
          }
          if (prop in dynamicLayoutProps.shared) {
            return dynamicLayoutProps.shared
          }
          const staticProps = arrowOuterLayoutStaticProps()
          if (staticProps && prop in staticProps) {
            return staticProps
          }
          if (prop in pageStore.props) {
            return pageStore.props as unknown as Record<string | symbol, unknown>
          }
          return null
        }

        const dualArg = new Proxy((() => getLazyPage()) as (() => JSX.Element) & Record<string, unknown>, {
          apply() {
            return getLazyPage()
          },
          get(_target, prop, receiver) {
            // Match `layoutPropsProxy`: expose `$PROXY` in `has` and short-circuit it
            // here so Solid 2.0 `isStatic()` and JSX prop spreads treat `dualArg` as
            // a reactive proxy.
            if (prop === $PROXY) {
              return undefined
            }
            if (prop === 'children') {
              return getLazyPage()
            }
            const source = findDualSource(prop)
            return source ? Reflect.get(source, prop, receiver) : undefined
          },
          has(_target, prop) {
            if (prop === $PROXY || prop === 'children') {
              return true
            }
            return (getObserver() ? findDualSource(prop) : untrack(() => findDualSource(prop))) !== null
          },
          ownKeys() {
            const readOwnKeys = () => {
              const name = arrowOuterLayoutName()
              const staticProps = arrowOuterLayoutStaticProps()
              const keys = new Set<string | symbol>(['children'])
              for (const k of Reflect.ownKeys(pageStore.props)) keys.add(k)
              if (staticProps) {
                for (const k of Reflect.ownKeys(staticProps)) keys.add(k)
              }
              for (const k of Reflect.ownKeys(dynamicLayoutProps.shared)) keys.add(k)
              if (name && dynamicLayoutProps.named[name]) {
                for (const k of Reflect.ownKeys(dynamicLayoutProps.named[name])) keys.add(k)
              }
              return Array.from(keys)
            }
            return getObserver() ? readOwnKeys() : untrack(readOwnKeys)
          },
          getOwnPropertyDescriptor(_target, prop) {
            if (prop === $PROXY) {
              return undefined
            }
            if (prop === 'children') {
              return {
                enumerable: true,
                configurable: true,
                get: getLazyPage,
              }
            }
            const source = getObserver() ? findDualSource(prop) : untrack(() => findDualSource(prop))
            if (!source) {
              return undefined
            }
            const desc = Reflect.getOwnPropertyDescriptor(source, prop)
            if (desc && !desc.configurable) {
              return { ...desc, configurable: true }
            }
            return desc
          },
        })

        const result = untrack(() => (arrowFn as LayoutFunction)(dualArg))

        if (isRenderedLayoutOutput(result, dualArg)) {
          activeArrowOuterLayout = arrowFn
          onCleanup(() => {
            if (activeArrowOuterLayout === arrowFn) {
              activeArrowOuterLayout = null
            }
          })
          return { kind: 'jsx', node: result as JSX.Element }
        }

        return { kind: 'callback', fn: arrowFn }
      })

      const unifiedLayoutsMemo = createMemo(() => {
        const evaluated = arrowEvalMemo()
        if (evaluated.kind === 'jsx') {
          return [] as ReturnType<typeof normalizeLayouts>
        }
        if (evaluated.kind === 'callback') {
          return resolveLayoutList(evaluated.fn(pageStore.props), true)
        }
        return resolveNonArrowLayouts(currentView().component)
      })

      return createComponent(Show as any, {
        get when() {
          const evaluated = arrowEvalMemo()
          return evaluated.kind === 'jsx' ? evaluated : null
        },
        get fallback() {
          return renderNestedLayoutFrom(unifiedLayoutsMemo, 0)
        },
        children: (jsxState: () => { kind: 'jsx'; node: JSX.Element }) => () => jsxState().node,
      })
    }

    if (customChildren) {
      const hasPage = createMemo(() => Boolean(pageIdentity()))
      // Expose Component and key as lazy getters so callbacks that only call renderPage()
      // do not subscribe to pageIdentity() and keep outer wrappers and persistent layouts mounted.
      const customChildrenOptions = {
        get Component() {
          return pageIdentity()?.component as SolidComponent
        },
        props: pagePropsProxy,
        get key() {
          return pageIdentity()?.key ?? null
        },
        renderPage: renderResolvedPage,
      }

      return createMemo(() => {
        if (!hasPage()) {
          return null
        }

        return customChildren(customChildrenOptions)
      }) as unknown as JSX.Element
    }

    return renderResolvedPage()
  }

  return createComponent(HydrationContext, {
    value: hydrationState,
    get children() {
      return createComponent(HeadContext, {
        value: headManager,
        get children() {
          return createComponent(PageContext, {
            value: pageStore as SolidPage<SharedProps>,
            get children() {
              return createComponent(AppContent, {})
            },
          })
        },
      })
    },
  })
}
