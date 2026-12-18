import { Page, router } from '@inertiajs/core'
import { render } from '@solidjs/web'
import { createContext, createSignal, flush, onSettled, Show, useContext } from 'solid-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  App,
  createInertiaApp,
  Deferred,
  resetLayoutProps,
  setLayoutProps,
  usePage,
  useProp,
  WhenMounted,
} from '../src'
import { __resetRouterStateForTests } from '../src/App'

function makePage(overrides: Partial<Page> = {}): Page {
  return {
    component: 'Home',
    props: { errors: {}, name: 'Alice' },
    url: '/',
    version: '1',
    clearHistory: false,
    encryptHistory: false,
    rescuedProps: [],
    flash: {},
    rememberedState: {},
    ...overrides,
  }
}

describe('App, Layouts, usePage, useProp, Deferred, WhenMounted', () => {
  let container: HTMLDivElement
  let dispose: (() => void) | undefined

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    container.remove()
    resetLayoutProps()
    __resetRouterStateForTests()
    vi.restoreAllMocks()
  })

  it('renders initial page component and provides reactive usePage()', async () => {
    let swapFn: ((args: any) => Promise<unknown>) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      swapFn = swapComponent as any
    })

    function Home(props: { name: string }) {
      const page = usePage<{ name: string }>()
      return (
        <div>
          <span data-testid="prop">{props.name}</span>
          <span data-testid="page-prop">{page.props.name}</span>
          <span data-testid="url">{page.url}</span>
        </div>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, name: 'Alice' },
            url: '/home',
          })}
          initialComponent={Home}
          resolveComponent={() => Home}
        />
      ),
      container,
    )

    expect(container.querySelector('[data-testid="prop"]')?.textContent).toBe('Alice')
    expect(container.querySelector('[data-testid="page-prop"]')?.textContent).toBe('Alice')
    expect(container.querySelector('[data-testid="url"]')?.textContent).toBe('/home')

    await swapFn!({
      component: Home,
      page: makePage({ props: { errors: {}, name: 'Bob' }, url: '/profile' }),
      preserveState: true,
    })

    expect(container.querySelector('[data-testid="prop"]')?.textContent).toBe('Bob')
    expect(container.querySelector('[data-testid="page-prop"]')?.textContent).toBe('Bob')
    expect(container.querySelector('[data-testid="url"]')?.textContent).toBe('/profile')
  })

  it('preserves persistent layout state across page swaps and supports setLayoutProps', async () => {
    let swapFn: ((args: any) => Promise<unknown>) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      swapFn = swapComponent as any
    })

    let layoutMounts = 0
    function MainLayout(props: { title?: string; children?: any }) {
      layoutMounts++
      const [counter, setCounter] = createSignal(0)
      return (
        <div>
          <header data-testid="layout-title">{props.title ?? 'Default'}</header>
          <button data-testid="inc" onClick={() => setCounter((c) => c + 1)}>
            {counter()}
          </button>
          <main>{props.children}</main>
        </div>
      )
    }

    function PageA() {
      setLayoutProps({ title: 'Page A Title' })
      return <div data-testid="page">Page A</div>
    }
    PageA.layout = MainLayout

    function PageB() {
      setLayoutProps({ title: 'Page B Title' })
      return <div data-testid="page">Page B</div>
    }
    PageB.layout = MainLayout

    dispose = render(
      () => <App initialPage={makePage({ component: 'A' })} initialComponent={PageA} resolveComponent={() => PageB} />,
      container,
    )

    flush()
    await Promise.resolve()
    flush()
    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="layout-title"]')?.textContent).toBe('Page A Title')
    ;(container.querySelector('[data-testid="inc"]') as HTMLButtonElement).click()
    flush()
    expect(container.querySelector('[data-testid="inc"]')?.textContent).toBe('1')

    await swapFn!({
      component: PageB,
      page: makePage({ component: 'B' }),
      preserveState: false,
    })

    await Promise.resolve()
    flush()
    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="inc"]')?.textContent).toBe('1')
    expect(container.querySelector('[data-testid="page"]')?.textContent).toBe('Page B')
    expect(container.querySelector('[data-testid="layout-title"]')?.textContent).toBe('Page B Title')
  })

  it('supports layout render functions calling usePage() and identity (page) => page opt-out', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})

    let settledCount = 0
    function SiteLayout(props: { children?: any }) {
      const page = usePage<{ name: string }>()
      onSettled(() => {
        settledCount++
      })
      return (
        <section data-testid="site-layout">
          <span data-testid="layout-url">{page.url}</span>
          {props.children}
        </section>
      )
    }

    function CustomPage() {
      return <div data-testid="custom-page">Custom</div>
    }
    CustomPage.layout = (page: any) => <SiteLayout>{page}</SiteLayout>

    dispose = render(
      () => (
        <App
          initialPage={makePage({ url: '/custom' })}
          initialComponent={CustomPage}
          resolveComponent={() => CustomPage}
        />
      ),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    expect(settledCount).toBe(1)
    expect(container.querySelector('[data-testid="layout-url"]')?.textContent).toBe('/custom')
    expect(container.querySelector('[data-testid="custom-page"]')?.textContent).toBe('Custom')

    dispose()

    function DefaultLayout(props: { children?: any }) {
      return <div data-testid="default-layout">{props.children}</div>
    }

    function BarePage() {
      return <div data-testid="bare-page">Bare</div>
    }
    BarePage.layout = (page: any) => page

    dispose = render(
      () => (
        <App
          initialPage={makePage({ url: '/bare' })}
          initialComponent={BarePage}
          resolveComponent={() => BarePage}
          defaultLayout={() => DefaultLayout}
        />
      ),
      container,
    )

    flush()
    expect(container.querySelector('[data-testid="default-layout"]')).toBeNull()
    expect(container.querySelector('[data-testid="bare-page"]')?.textContent).toBe('Bare')
  })

  it('propagates Solid Context top-down across nested layout arrays', () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const ThemeContext = createContext('light')

    function OuterLayout(props: { children?: any }) {
      return (
        <ThemeContext value="dark">
          <div data-testid="outer">{props.children}</div>
        </ThemeContext>
      )
    }

    function InnerLayout(props: { children?: any }) {
      const theme = useContext(ThemeContext)
      return (
        <div data-testid="inner" data-theme={theme}>
          {props.children}
        </div>
      )
    }

    function NestedPage() {
      const theme = useContext(ThemeContext)
      return <span data-testid="page-theme">{theme}</span>
    }
    NestedPage.layout = [OuterLayout, InnerLayout]

    dispose = render(
      () => <App initialPage={makePage()} initialComponent={NestedPage} resolveComponent={() => NestedPage} />,
      container,
    )

    expect(container.querySelector('[data-testid="inner"]')?.getAttribute('data-theme')).toBe('dark')
    expect(container.querySelector('[data-testid="page-theme"]')?.textContent).toBe('dark')
  })

  it('propagates Solid Context from createInertiaApp withApp wrapper to page components', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    vi.spyOn(router, 'decryptHistory').mockResolvedValue(undefined as never)

    const AppContext = createContext('missing')

    function ContextPage() {
      const val = useContext(AppContext)
      return <div data-testid="with-app-ctx">{val}</div>
    }

    const mountEl = document.createElement('div')
    mountEl.id = 'with-app-root'
    document.body.appendChild(mountEl)

    try {
      await createInertiaApp({
        id: 'with-app-root',
        page: makePage({ component: 'ContextPage' }),
        resolve: () => ContextPage,
        progress: false,
        withApp: (app) => <AppContext value="provided-by-withApp">{app()}</AppContext>,
      })

      flush()
      expect(mountEl.querySelector('[data-testid="with-app-ctx"]')?.textContent).toBe('provided-by-withApp')
    } finally {
      mountEl.remove()
    }
  })

  it('supports useProp reactive value, loaded, and loading state', async () => {
    let swapFn: ((args: any) => Promise<unknown>) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      swapFn = swapComponent as any
    })

    function Profile() {
      const userName = useProp<string>('user.name')
      return (
        <div>
          <span data-testid="name">{userName.value}</span>
          <span data-testid="loaded">{userName.loaded ? 'yes' : 'no'}</span>
          <span data-testid="loading">{userName.loading ? 'yes' : 'no'}</span>
        </div>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, user: { name: 'Jane' } },
          })}
          initialComponent={Profile}
          resolveComponent={() => Profile}
        />
      ),
      container,
    )

    expect(container.querySelector('[data-testid="name"]')?.textContent).toBe('Jane')
    expect(container.querySelector('[data-testid="loaded"]')?.textContent).toBe('yes')
    expect(container.querySelector('[data-testid="loading"]')?.textContent).toBe('no')

    await swapFn!({
      component: Profile,
      page: makePage({ props: { errors: {}, user: { name: 'Updated' } } }),
      preserveState: true,
    })

    expect(container.querySelector('[data-testid="name"]')?.textContent).toBe('Updated')
  })

  it('renders Deferred fallback without eager instantiation and evaluates rescue once', async () => {
    let swapFn: ((args: any) => Promise<unknown>) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      swapFn = swapComponent as any
    })

    let fallbackInstantiations = 0
    let rescueInstantiations = 0

    function Spinner() {
      fallbackInstantiations++
      return <div data-testid="fallback">Loading...</div>
    }

    function ErrorBox() {
      rescueInstantiations++
      return <div data-testid="rescue">Failed</div>
    }

    function DeferPage(props: { users?: string[] }) {
      return (
        <Deferred data="users" fallback={<Spinner />} rescue={<ErrorBox />}>
          <div data-testid="loaded">{props.users?.join(',')}</div>
        </Deferred>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({ props: { errors: {}, users: ['Alice'] } })}
          initialComponent={DeferPage}
          resolveComponent={() => DeferPage}
        />
      ),
      container,
    )

    // Data was already present: fallback and rescue must never have been instantiated
    expect(container.querySelector('[data-testid="loaded"]')?.textContent).toBe('Alice')
    expect(fallbackInstantiations).toBe(0)
    expect(rescueInstantiations).toBe(0)

    await swapFn!({
      component: DeferPage,
      page: makePage({ props: { errors: {} }, rescuedProps: ['users'] }),
      preserveState: true,
    })

    expect(container.querySelector('[data-testid="rescue"]')?.textContent).toBe('Failed')
    expect(rescueInstantiations).toBe(1)
    expect(fallbackInstantiations).toBe(0)
  })

  it('supports layout render functions whose root returns a Solid Context provider', () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const LayoutCtx = createContext('none')

    function ProviderLayout(props: { children?: any }) {
      return (
        <LayoutCtx value="from-provider-layout">
          <div data-testid="provider-shell">{props.children}</div>
        </LayoutCtx>
      )
    }

    function CtxPage() {
      const value = useContext(LayoutCtx)
      return <span data-testid="ctx-page">{value}</span>
    }
    CtxPage.layout = (page: any) => <ProviderLayout>{page}</ProviderLayout>

    dispose = render(
      () => <App initialPage={makePage()} initialComponent={CtxPage} resolveComponent={() => CtxPage} />,
      container,
    )

    flush()
    expect(container.querySelector('[data-testid="provider-shell"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="ctx-page"]')?.textContent).toBe('from-provider-layout')
  })

  it('replays pendingInitialSwap inside onSettled without throwing flush() reentrancy error', async () => {
    function InitialPage() {
      return <div data-testid="page">Initial</div>
    }
    function RestoredPage() {
      return <div data-testid="page">Restored</div>
    }

    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      // Simulate back_forward history restoration triggering swap before App onSettled runs
      void swapComponent({
        component: RestoredPage,
        page: makePage({ component: 'Restored', url: '/restored' }),
        preserveState: false,
        initialRender: false,
      })
    })

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'Initial', url: '/' })}
          initialComponent={InitialPage}
          resolveComponent={() => RestoredPage}
        />
      ),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    expect(container.querySelector('[data-testid="page"]')?.textContent).toBe('Restored')
  })

  it('handles router.flash() called inside onSettled without reentrant flush() error', async () => {
    let flashCb: ((flash: Record<string, unknown>) => void) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ onFlash }) => {
      flashCb = onFlash as any
    })

    function FlashOnMountPage() {
      const page = usePage()
      onSettled(() => {
        flashCb?.({ notice: 'Saved on settle' })
      })
      return <div data-testid="flash">{String((page.flash as any)?.notice ?? '')}</div>
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'FlashOnMountPage' })}
          initialComponent={FlashOnMountPage}
          resolveComponent={() => FlashOnMountPage}
        />
      ),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    expect(container.querySelector('[data-testid="flash"]')?.textContent).toBe('Saved on settle')
  })

  it('renders WhenMounted children after client mount', async () => {
    dispose = render(
      () => (
        <WhenMounted fallback={<span data-testid="fb">SSR</span>}>
          <span data-testid="mounted">Mounted!</span>
        </WhenMounted>
      ),
      container,
    )

    await Promise.resolve()
    flush()

    expect(container.querySelector('[data-testid="mounted"]')?.textContent).toBe('Mounted!')
  })

  it('does not leak Function properties (name, length) into layout callback props when absent', () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})

    function NamedLayout(props: { title?: string; len?: number; hasName?: boolean; children?: any }) {
      return (
        <div>
          <span data-testid="layout-title">{props.title}</span>
          <span data-testid="layout-len">{String(props.len)}</span>
          <span data-testid="layout-has-name">{String(props.hasName)}</span>
          {props.children}
        </div>
      )
    }

    function CallbackPage() {
      return <div>Body</div>
    }
    CallbackPage.layout = (props: Record<string, any>) => [
      NamedLayout,
      {
        title: props.name ?? 'Anonymous',
        len: props.length ?? -1,
        hasName: 'name' in props,
      },
    ]

    dispose = render(
      () => (
        <App
          initialPage={makePage({ props: { errors: {} } })}
          initialComponent={CallbackPage}
          resolveComponent={() => CallbackPage}
        />
      ),
      container,
    )

    flush()
    expect(container.querySelector('[data-testid="layout-title"]')?.textContent).toBe('Anonymous')
    expect(container.querySelector('[data-testid="layout-len"]')?.textContent).toBe('-1')
    expect(container.querySelector('[data-testid="layout-has-name"]')?.textContent).toBe('false')
  })

  it('preserves shared outer persistent layout when inner nested layout changes', async () => {
    let swapFn: ((args: any) => Promise<unknown>) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      swapFn = swapComponent
    })

    let outerMounts = 0
    let innerAMounts = 0
    let innerBMounts = 0

    function OuterLayout(props: { children?: any }) {
      outerMounts++
      return <section data-testid="outer">{props.children}</section>
    }

    function InnerLayoutA(props: { children?: any }) {
      innerAMounts++
      return <div data-testid="inner-a">{props.children}</div>
    }

    function InnerLayoutB(props: { children?: any }) {
      innerBMounts++
      return <div data-testid="inner-b">{props.children}</div>
    }

    function PageA() {
      return <span data-testid="leaf">A</span>
    }
    PageA.layout = [OuterLayout, InnerLayoutA]

    function PageB() {
      return <span data-testid="leaf">B</span>
    }
    PageB.layout = [OuterLayout, InnerLayoutB]

    dispose = render(
      () => (
        <App initialPage={makePage({ component: 'PageA' })} initialComponent={PageA} resolveComponent={() => PageA} />
      ),
      container,
    )

    flush()
    const outerBefore = container.querySelector('[data-testid="outer"]')
    expect(outerMounts).toBe(1)
    expect(innerAMounts).toBe(1)

    await swapFn!({
      component: PageB,
      page: makePage({ component: 'PageB' }),
      preserveState: false,
    })

    expect(outerMounts).toBe(1)
    expect(innerBMounts).toBe(1)
    expect(container.querySelector('[data-testid="outer"]')).toBe(outerBefore)
    expect(container.querySelector('[data-testid="inner-b"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="leaf"]')?.textContent).toBe('B')
  })

  it('resets dynamic layout props synchronously during applySwap when preserveState is false', async () => {
    let swapFn: ((args: any) => Promise<unknown>) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      swapFn = swapComponent
    })

    function SharedLayout(props: { title?: string; children?: any }) {
      return (
        <div>
          <span data-testid="shared-title">{props.title ?? 'Default'}</span>
          {props.children}
        </div>
      )
    }

    function PageA() {
      setLayoutProps({ title: 'From Page A' })
      return <div>A</div>
    }
    PageA.layout = SharedLayout

    function PageB() {
      return <div>B</div>
    }
    PageB.layout = SharedLayout

    dispose = render(
      () => (
        <App initialPage={makePage({ component: 'PageA' })} initialComponent={PageA} resolveComponent={() => PageA} />
      ),
      container,
    )

    flush()
    await Promise.resolve()
    flush()
    expect(container.querySelector('[data-testid="shared-title"]')?.textContent).toBe('From Page A')

    await swapFn!({
      component: PageB,
      page: makePage({ component: 'PageB' }),
      preserveState: false,
    })

    // Immediately after swapComponent resolves (no extra microtask), stale layout prop must already be cleared
    expect(container.querySelector('[data-testid="shared-title"]')?.textContent).toBe('Default')
  })

  it('remounts same page component on consecutive preserveState: false swaps even within the same millisecond', async () => {
    let swapFn: ((args: any) => Promise<unknown>) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      swapFn = swapComponent
    })
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000)

    let mountCount = 0
    function SamePage(props: { id?: number }) {
      mountCount++
      return <span data-testid="same-page">{props.id}</span>
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            component: 'SamePage',
            props: { errors: {}, id: 1 },
          })}
          initialComponent={SamePage}
          resolveComponent={() => SamePage}
        />
      ),
      container,
    )

    flush()
    expect(mountCount).toBe(1)

    await swapFn!({
      component: SamePage,
      page: makePage({ component: 'SamePage', props: { errors: {}, id: 2 } }),
      preserveState: false,
    })
    await swapFn!({
      component: SamePage,
      page: makePage({ component: 'SamePage', props: { errors: {}, id: 3 } }),
      preserveState: false,
    })

    expect(mountCount).toBe(3)
    expect(container.querySelector('[data-testid="same-page"]')?.textContent).toBe('3')
  })

  it('supports arrow-function layout components without misidentifying them as layout render functions', () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})

    const ArrowLayout = (props: { children?: any; title?: string }) => (
      <section data-testid="arrow-layout" data-title={props.title ?? ''}>
        {props.children}
      </section>
    )

    function PageWithArrowLayout(props: { greeting?: string }) {
      return <span data-testid="arrow-page">{props.greeting}</span>
    }
    ;(PageWithArrowLayout as any).layout = ArrowLayout

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, title: 'Dash', greeting: 'Hello Arrow' },
          })}
          initialComponent={PageWithArrowLayout}
          resolveComponent={() => PageWithArrowLayout}
        />
      ),
      container,
    )

    flush()
    expect(container.querySelector('[data-testid="arrow-layout"]')?.getAttribute('data-title')).toBe('Dash')
    expect(container.querySelector('[data-testid="arrow-page"]')?.textContent).toBe('Hello Arrow')
  })

  it('does not mount duplicate page instances when a layout reads props.children more than once', () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    let pageMounts = 0

    function DoubleReadLayout(props: { children?: any }) {
      const hasChildren = Boolean(props.children)
      return (
        <div data-testid="double-read" data-has={String(hasChildren)}>
          {props.children}
        </div>
      )
    }

    function CountedPage() {
      pageMounts++
      return <span data-testid="counted-page">Only Once</span>
    }
    ;(CountedPage as any).layout = DoubleReadLayout

    dispose = render(
      () => <App initialPage={makePage()} initialComponent={CountedPage} resolveComponent={() => CountedPage} />,
      container,
    )

    flush()
    expect(pageMounts).toBe(1)
    expect(container.querySelector('[data-testid="counted-page"]')?.textContent).toBe('Only Once')
  })

  it('Deferred falls through to fallback when rescue is false or null', () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})

    function DeferFalsyRescuePage() {
      return (
        <Deferred data="users" fallback={<div data-testid="fallback">Fallback</div>} rescue={false as any}>
          <div data-testid="loaded">Loaded</div>
        </Deferred>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {} },
            rescuedProps: ['users'],
          })}
          initialComponent={DeferFalsyRescuePage}
          resolveComponent={() => DeferFalsyRescuePage}
        />
      ),
      container,
    )

    flush()
    expect(container.querySelector('[data-testid="fallback"]')?.textContent).toBe('Fallback')
  })

  it('invalidates cached layout children when a persistent layout unmounts and remounts props.children', async () => {
    let swapFn: ((args: any) => Promise<unknown>) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      swapFn = swapComponent as any
    })

    const [visible, setVisible] = createSignal(true)

    function ToggleLayout(props: { children?: any }) {
      return (
        <div data-testid="toggle-layout">
          <Show when={visible()} fallback={<span data-testid="hidden">Hidden</span>}>
            {props.children}
          </Show>
        </div>
      )
    }

    function PageA() {
      return <span data-testid="page-label">Page A</span>
    }
    ;(PageA as any).layout = ToggleLayout

    function PageB() {
      return <span data-testid="page-label">Page B</span>
    }
    ;(PageB as any).layout = ToggleLayout

    dispose = render(
      () => (
        <App initialPage={makePage({ component: 'PageA' })} initialComponent={PageA} resolveComponent={() => PageB} />
      ),
      container,
    )

    flush()
    expect(container.querySelector('[data-testid="page-label"]')?.textContent).toBe('Page A')

    setVisible(false)
    flush()
    expect(container.querySelector('[data-testid="hidden"]')?.textContent).toBe('Hidden')

    setVisible(true)
    flush()
    expect(container.querySelector('[data-testid="page-label"]')?.textContent).toBe('Page A')

    await swapFn!({
      component: PageB,
      page: makePage({ component: 'PageB' }),
      preserveState: false,
    })

    expect(container.querySelector('[data-testid="page-label"]')?.textContent).toBe('Page B')
  })

  it('classifies gated layout render functions as LayoutFunction even when children are deferred behind Show', () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const [ready, setReady] = createSignal(false)

    function GatedShell(props: { children?: any }) {
      return (
        <div data-testid="gated-shell">
          <Show when={ready()} fallback={<span data-testid="gated-fallback">Waiting</span>}>
            {props.children}
          </Show>
        </div>
      )
    }

    function GatedPage() {
      return <span data-testid="gated-page">Revealed</span>
    }
    ;(GatedPage as any).layout = (page: any) => <GatedShell>{page()}</GatedShell>

    dispose = render(
      () => <App initialPage={makePage()} initialComponent={GatedPage} resolveComponent={() => GatedPage} />,
      container,
    )

    flush()
    expect(container.querySelector('[data-testid="gated-fallback"]')?.textContent).toBe('Waiting')

    setReady(true)
    flush()
    expect(container.querySelector('[data-testid="gated-page"]')?.textContent).toBe('Revealed')
  })
})
