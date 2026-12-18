import { Page, router } from '@inertiajs/core'
import { render } from '@solidjs/web'
import { Match, Show, Switch, createMemo, createRoot, createSignal, flush, For } from 'solid-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App, InfiniteScroll, usePoll, usePrefetch, useRemember, WhenVisible } from '../src'
import { __resetRouterStateForTests } from '../src/App'
import { configureEcho, echo, echoIsConfigured } from '../src/echo'
import { isSolidAccessor } from '../src/isSolidAccessor'

function makePage(overrides: Partial<Page> = {}): Page {
  return {
    component: 'Home',
    props: { errors: {} },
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

describe('useRemember, usePoll, usePrefetch, WhenVisible, InfiniteScroll, echo', () => {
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
    __resetRouterStateForTests()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('useRemember restores from router and persists changes with excludeKeys', () => {
    vi.spyOn(router, 'restore').mockReturnValue({
      name: 'Restored',
      password: '',
    })
    const rememberSpy = vi.spyOn(router, 'remember').mockImplementation(() => {})

    const [state, setState] = createRoot((cleanup) => {
      dispose = cleanup
      return useRemember({ name: 'Initial', password: 'secret' }, 'profile-form', () => ['password'])
    })

    expect(state()).toEqual({ name: 'Restored', password: '' })
    flush()
    expect(rememberSpy).toHaveBeenCalledWith({ name: 'Restored' }, 'profile-form')

    setState({ name: 'Updated', password: '123' })
    flush()
    expect(rememberSpy).toHaveBeenLastCalledWith({ name: 'Updated' }, 'profile-form')
  })

  it('usePoll registers with router.poll and destroys on cleanup', () => {
    const stopSpy = vi.fn()
    const startSpy = vi.fn()
    const destroySpy = vi.fn()
    const pollSpy = vi.spyOn(router, 'poll').mockReturnValue({
      start: startSpy,
      stop: stopSpy,
      destroy: destroySpy,
    } as any)

    let cleanupFn: (() => void) | undefined
    const controls = createRoot((cleanup) => {
      cleanupFn = cleanup
      return usePoll(5000, { only: ['stats'] })
    })

    flush()
    expect(pollSpy).toHaveBeenCalledWith(5000, { only: ['stats'] }, { autoStart: true })
    controls.stop()
    expect(stopSpy).toHaveBeenCalledTimes(1)

    cleanupFn?.()
    expect(destroySpy).toHaveBeenCalledTimes(1)
  })

  it('usePrefetch returns reactive state and flush helper', () => {
    vi.spyOn(router, 'getCached').mockReturnValue({
      staleTimestamp: 12345,
    } as any)
    vi.spyOn(router, 'getPrefetching').mockReturnValue(null)
    const flushSpy = vi.spyOn(router, 'flush').mockImplementation(() => {})

    const prefetch = createRoot((cleanup) => {
      dispose = cleanup
      return usePrefetch({ method: 'get' })
    })

    expect(prefetch.lastUpdatedAt).toBe(12345)
    expect(prefetch.isPrefetched).toBe(true)
    expect(prefetch.isPrefetching).toBe(false)

    prefetch.flush()
    expect(flushSpy).toHaveBeenCalledWith(window.location.pathname, {
      method: 'get',
    })
  })

  it('WhenVisible triggers router.reload when element intersects viewport', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    let observerCallback: ((entries: IntersectionObserverEntry[]) => void) | undefined
    const disconnectSpy = vi.fn()

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: any) {
          observerCallback = cb
        }
        observe() {}
        disconnect() {
          disconnectSpy()
        }
      },
    )

    const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      options?.onStart?.()
      options?.onFinish?.()
    })

    function PageWithWhenVisible() {
      return (
        <WhenVisible data="stats" fallback={<span data-testid="loading">Loading...</span>}>
          <span data-testid="loaded">Stats Ready</span>
        </WhenVisible>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage()}
          initialComponent={PageWithWhenVisible}
          resolveComponent={() => PageWithWhenVisible}
        />
      ),
      container,
    )

    flush()
    expect(container.querySelector('[data-testid="loading"]')?.textContent).toBe('Loading...')

    observerCallback?.([{ isIntersecting: true } as IntersectionObserverEntry])
    flush()

    expect(reloadSpy).toHaveBeenCalledTimes(1)
    expect(reloadSpy.mock.calls[0][0]).toMatchObject({ only: ['stats'] })
    expect(container.querySelector('[data-testid="loaded"]')?.textContent).toBe('Stats Ready')
    expect(disconnectSpy).toHaveBeenCalled()
  })

  it('InfiniteScroll forwards reloadOptions in ref.fetchNext and preserves next slot DOM node across loading toggles', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    vi.stubGlobal(
      'MutationObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )

    let finishReload: (() => void) | undefined
    const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      options?.onBefore?.({} as any)
      options?.onStart?.({} as any)
      finishReload = () => {
        options?.onSuccess?.({} as any)
        options?.onFinish?.({} as any)
      }
    })

    let scrollRef: any
    let nextSlotRenderCount = 0

    function FeedPage() {
      return (
        <InfiniteScroll
          data="items"
          manual
          ref={(api) => {
            scrollRef = api
          }}
          next={(slot) => {
            nextSlotRenderCount++
            return (
              <button data-testid="load-more" onClick={slot.fetch}>
                {slot.loading ? 'Loading...' : 'Load More'}
              </button>
            )
          }}
        >
          <div>Item 1</div>
        </InfiniteScroll>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, items: ['Item 1'] },
            scrollProps: {
              items: {
                pageName: 'page',
                currentPage: 1,
                previousPage: null,
                nextPage: 2,
                reset: false,
              },
            },
          })}
          initialComponent={FeedPage}
          resolveComponent={() => FeedPage}
        />
      ),
      container,
    )

    flush()
    const buttonBefore = container.querySelector('[data-testid="load-more"]')
    expect(buttonBefore).not.toBeNull()
    expect(nextSlotRenderCount).toBe(1)

    scrollRef.fetchNext({ headers: { 'X-Custom': '1' } })
    flush()

    expect(reloadSpy).toHaveBeenCalledTimes(1)
    expect(reloadSpy.mock.calls[0][0]).toMatchObject({
      headers: { 'X-Custom': '1' },
    })
    expect(buttonBefore?.textContent).toBe('Loading...')
    expect(container.querySelector('[data-testid="load-more"]')).toBe(buttonBefore)

    finishReload?.()
    flush()

    expect(buttonBefore?.textContent).toBe('Load More')
    // Slot must not have been torn down and recreated during loading state transition
    expect(container.querySelector('[data-testid="load-more"]')).toBe(buttonBefore)
    expect(nextSlotRenderCount).toBe(1)
  })

  it('InfiniteScroll preserves <For> item DOM nodes without tearing down on list updates', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    vi.stubGlobal(
      'MutationObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )

    const [items, setItems] = createSignal(['A', 'B'])

    function ListPage() {
      return (
        <InfiniteScroll data="items" manual>
          <For each={items()}>{(item) => <span data-item={item}>{item}</span>}</For>
        </InfiniteScroll>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, items: ['A', 'B'] },
            scrollProps: {
              items: {
                pageName: 'page',
                currentPage: 1,
                previousPage: null,
                nextPage: 2,
                reset: false,
              },
            },
          })}
          initialComponent={ListPage}
          resolveComponent={() => ListPage}
        />
      ),
      container,
    )

    flush()
    const firstBefore = container.querySelector('[data-item="A"]')
    expect(firstBefore).not.toBeNull()

    setItems(['A', 'B', 'C'])
    flush()

    expect(container.querySelector('[data-item="A"]')).toBe(firstBefore)
    expect(container.querySelector('[data-item="C"]')?.textContent).toBe('C')
  })

  it('WhenVisible always does not recreate IntersectionObserver or double-fetch after initial load', () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    let observeCalls = 0

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        cb: any
        constructor(cb: any) {
          this.cb = cb
        }
        observe() {
          observeCalls++
          // Per IntersectionObserver spec, observe() reports initial intersection state
          this.cb([{ isIntersecting: true } as IntersectionObserverEntry])
        }
        disconnect() {}
      },
    )

    const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      options?.onStart?.()
      options?.onFinish?.()
    })

    function AlwaysVisiblePage() {
      return (
        <WhenVisible always data="stats" fallback={<span>Loading...</span>}>
          <span>Loaded</span>
        </WhenVisible>
      )
    }

    dispose = render(
      () => (
        <App initialPage={makePage()} initialComponent={AlwaysVisiblePage} resolveComponent={() => AlwaysVisiblePage} />
      ),
      container,
    )

    flush()
    expect(observeCalls).toBe(1)
    expect(reloadSpy).toHaveBeenCalledTimes(1)
  })

  it('echo module configures Echo instance and creates live adapter', () => {
    expect(echoIsConfigured()).toBe(false)

    const fakeEcho = { channel: vi.fn(), private: vi.fn(), leave: vi.fn() }
    configureEcho(fakeEcho as any)
    expect(echoIsConfigured()).toBe(true)

    const adapter = echo()
    expect(adapter).toBeDefined()
    expect(typeof (adapter.transport as { subscribe?: unknown }).subscribe).toBe('function')
  })

  it('InfiniteScroll accepts reactive props without emitting STRICT_READ_UNTRACKED', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    vi.stubGlobal(
      'MutationObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const [rev] = createSignal(false)
    const [buf] = createSignal(50)
    const [onlyNext] = createSignal(false)
    const [autoScroll] = createSignal(false)

    function ReactiveFeedPage() {
      return (
        <InfiniteScroll data="items" reverse={rev()} buffer={buf()} onlyNext={onlyNext()} autoScroll={autoScroll()}>
          <div>Item 1</div>
        </InfiniteScroll>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, items: ['Item 1'] },
            scrollProps: {
              items: {
                pageName: 'page',
                currentPage: 1,
                previousPage: null,
                nextPage: 2,
                reset: false,
              },
            },
          })}
          initialComponent={ReactiveFeedPage}
          resolveComponent={() => ReactiveFeedPage}
        />
      ),
      container,
    )

    flush()
    const allLogs = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((a) => a.join(' '))
    expect(allLogs.filter((m) => m.includes('STRICT_READ_UNTRACKED'))).toEqual([])
  })

  it('WhenVisible resets fetching state when params.onBefore cancels the reload', () => {
    let observerCb: ((entries: any[]) => void) | undefined
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: any[]) => void) {
          observerCb = cb
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )

    let allowLoad = false
    const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      if (options?.onBefore?.({} as any) === false) {
        return
      }
      options?.onStart?.({} as any)
      options?.onFinish?.({} as any)
    })

    function CancellablePage() {
      return (
        <WhenVisible
          data="stats"
          always
          params={{ onBefore: () => allowLoad }}
          fallback={<span data-testid="wv-fallback">Waiting</span>}
        >
          {(slot) => <span data-testid="wv-status">{slot.fetching ? 'fetching' : 'idle'}</span>}
        </WhenVisible>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({ props: { errors: {} } })}
          initialComponent={CancellablePage}
          resolveComponent={() => CancellablePage}
        />
      ),
      container,
    )

    flush()
    observerCb?.([{ isIntersecting: true }])
    flush()
    expect(reloadSpy).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-testid="wv-fallback"]')?.textContent).toBe('Waiting')

    allowLoad = true
    observerCb?.([{ isIntersecting: true }])
    flush()
    expect(reloadSpy).toHaveBeenCalledTimes(2)
    expect(container.querySelector('[data-testid="wv-status"]')?.textContent).toBe('idle')
  })

  it('WhenVisible resets fetching state when global router.on("before") cancels the reload', () => {
    let observerCb: ((entries: any[]) => void) | undefined
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: any[]) => void) {
          observerCb = cb
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )

    let allowLoad = false
    const removeBefore = router.on('before', () => allowLoad)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    function GlobalGuardPage() {
      return (
        <WhenVisible data="stats" always fallback={<span data-testid="wv-global-fb">Blocked</span>}>
          {(slot) => <span data-testid="wv-global-status">{slot.fetching ? 'fetching' : 'idle'}</span>}
        </WhenVisible>
      )
    }

    try {
      dispose = render(
        () => (
          <App
            initialPage={makePage({ props: { errors: {} } })}
            initialComponent={GlobalGuardPage}
            resolveComponent={() => GlobalGuardPage}
          />
        ),
        container,
      )

      flush()
      observerCb?.([{ isIntersecting: true }])
      flush()
      expect(container.querySelector('[data-testid="wv-global-fb"]')?.textContent).toBe('Blocked')

      // Flip guard to allow and re-intersect: must not be wedged at fetching=true
      allowLoad = true
      const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
        options?.onStart?.({} as any)
        options?.onFinish?.({} as any)
      })
      observerCb?.([{ isIntersecting: true }])
      flush()
      expect(reloadSpy).toHaveBeenCalledTimes(1)
    } finally {
      removeBefore()
      vi.unstubAllGlobals()
    }
  })

  it('InfiniteScroll resolves CSS selector itemsElement (e.g. "tbody") post-commit on client mount and loads next page', () => {
    const observedTargets: Element[] = []
    let endObserverCb: ((entries: IntersectionObserverEntry[]) => void) | undefined

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        cb: (entries: IntersectionObserverEntry[]) => void
        constructor(cb: (entries: IntersectionObserverEntry[]) => void) {
          this.cb = cb
        }
        observe(target: Element) {
          observedTargets.push(target)
          endObserverCb = this.cb
        }
        unobserve() {}
        disconnect() {}
      },
    )

    const mutationTargets: Node[] = []
    vi.stubGlobal(
      'MutationObserver',
      class {
        observe(target: Node) {
          mutationTargets.push(target)
        }
        disconnect() {}
      },
    )

    const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      options?.onBefore?.({} as any)
      options?.onStart?.({} as any)
      options?.onSuccess?.({} as any)
      options?.onFinish?.({} as any)
    })

    function DataTablePage() {
      return (
        <InfiniteScroll data="users" itemsElement="tbody" buffer={3000}>
          <table>
            <tbody>
              <tr>
                <td>User 1</td>
              </tr>
            </tbody>
          </table>
        </InfiniteScroll>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, users: { data: [{ id: 1, name: 'User 1' }] } },
            scrollProps: {
              users: {
                pageName: 'page',
                currentPage: 1,
                previousPage: null,
                nextPage: 2,
                reset: false,
              },
            },
          })}
          initialComponent={DataTablePage}
          resolveComponent={() => DataTablePage}
        />
      ),
      container,
    )

    flush()
    flush()

    const tbody = container.querySelector('tbody')
    expect(tbody).not.toBeNull()
    expect(mutationTargets).toContain(tbody)
    expect(observedTargets.length).toBeGreaterThan(0)

    endObserverCb?.([{ isIntersecting: true } as IntersectionObserverEntry])
    flush()

    expect(reloadSpy).toHaveBeenCalledTimes(1)
  })

  it('InfiniteScroll resolves plain-let ref function targets post-commit and triggers fetchNext', () => {
    const observedTargets: Element[] = []
    let endObserverCb: ((entries: IntersectionObserverEntry[]) => void) | undefined

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        cb: (entries: IntersectionObserverEntry[]) => void
        constructor(cb: (entries: IntersectionObserverEntry[]) => void) {
          this.cb = cb
        }
        observe(target: Element) {
          observedTargets.push(target)
          endObserverCb = this.cb
        }
        unobserve() {}
        disconnect() {}
      },
    )

    vi.stubGlobal(
      'MutationObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )

    const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      options?.onBefore?.({} as any)
      options?.onStart?.({} as any)
      options?.onSuccess?.({} as any)
      options?.onFinish?.({} as any)
    })

    let sentinelEl: HTMLDivElement | undefined

    function CustomSentinelPage() {
      return (
        <InfiniteScroll data="users" endElement={() => sentinelEl ?? null}>
          <div>User 1</div>
          <div data-testid="end-sentinel" ref={(el) => (sentinelEl = el)} />
        </InfiniteScroll>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, users: { data: [{ id: 1, name: 'User 1' }] } },
            scrollProps: {
              users: {
                pageName: 'page',
                currentPage: 1,
                previousPage: null,
                nextPage: 2,
                reset: false,
              },
            },
          })}
          initialComponent={CustomSentinelPage}
          resolveComponent={() => CustomSentinelPage}
        />
      ),
      container,
    )

    flush()
    flush()

    const sentinel = container.querySelector('[data-testid="end-sentinel"]')
    expect(sentinel).not.toBeNull()
    expect(observedTargets).toContain(sentinel)

    endObserverCb?.([{ isIntersecting: true } as IntersectionObserverEntry])
    flush()

    expect(reloadSpy).toHaveBeenCalledTimes(1)
  })

  it('InfiniteScroll invokes rest-parameter slot functions with slotProps', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    vi.stubGlobal(
      'MutationObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )

    const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      options?.onBefore?.({} as any)
      options?.onStart?.({} as any)
      options?.onSuccess?.({} as any)
      options?.onFinish?.({} as any)
    })

    function RestSlotPage() {
      return (
        <InfiniteScroll
          data="users"
          manual
          next={(...args) => (
            <button data-testid="rest-next" onClick={() => args[0].fetch()}>
              {args[0].hasMore ? 'Load More' : 'Done'}
            </button>
          )}
        >
          <div>User 1</div>
        </InfiniteScroll>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, users: { data: [{ id: 1, name: 'User 1' }] } },
            scrollProps: {
              users: {
                pageName: 'page',
                currentPage: 1,
                previousPage: null,
                nextPage: 2,
                reset: false,
              },
            },
          })}
          initialComponent={RestSlotPage}
          resolveComponent={() => RestSlotPage}
        />
      ),
      container,
    )

    flush()
    const btn = container.querySelector('[data-testid="rest-next"]') as HTMLButtonElement | null
    expect(btn?.textContent).toBe('Load More')
    btn?.click()
    expect(reloadSpy).toHaveBeenCalledTimes(1)
  })

  it('InfiniteScroll resolves reactive signal getter targets without emitting STRICT_READ_UNTRACKED', () => {
    const observedTargets: Element[] = []
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe(target: Element) {
          observedTargets.push(target)
        }
        unobserve() {}
        disconnect() {}
      },
    )
    vi.stubGlobal(
      'MutationObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const [sentinel, setSentinel] = createSignal<HTMLElement | null>(null)

    function SignalTargetPage() {
      return (
        <InfiniteScroll data="users" endElement={sentinel}>
          <div>User 1</div>
          <div data-testid="signal-sentinel" />
        </InfiniteScroll>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, users: { data: [{ id: 1, name: 'User 1' }] } },
            scrollProps: {
              users: {
                pageName: 'page',
                currentPage: 1,
                previousPage: null,
                nextPage: 2,
                reset: false,
              },
            },
          })}
          initialComponent={SignalTargetPage}
          resolveComponent={() => SignalTargetPage}
        />
      ),
      container,
    )

    flush()
    const sentinelEl = container.querySelector('[data-testid="signal-sentinel"]') as HTMLElement
    expect(sentinelEl).not.toBeNull()
    setSentinel(sentinelEl)
    flush()
    flush()

    expect(observedTargets).toContain(sentinelEl)
    const diagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(diagnostics.filter((m) => m.includes('STRICT_READ_UNTRACKED'))).toEqual([])
  })

  it('isSolidAccessor identifies SolidJS 2.x client reactive accessors and rejects user render functions', () => {
    createRoot((disposeRoot) => {
      const [sig] = createSignal(1)
      const mem = createMemo(() => sig() * 2)
      const showNode = <Show when={true}>hi</Show>
      const forNode = <For each={[1, 2]}>{(n) => <span>{n}</span>}</For>
      const switchNode = (
        <Switch>
          <Match when={true}>m</Match>
        </Switch>
      )

      // SolidJS 2.x reactive accessors must be recognized so wrappers never unwrap them eagerly
      expect(isSolidAccessor(sig)).toBe(true)
      expect(isSolidAccessor(mem)).toBe(true)
      expect(isSolidAccessor(showNode)).toBe(true)
      expect(isSolidAccessor(forNode)).toBe(true)
      expect(isSolidAccessor(switchNode)).toBe(true)

      // User render functions (0-arg, 1-arg, default-param, rest-param, named) must NOT be treated as accessors
      expect(isSolidAccessor(() => null)).toBe(false)
      expect(isSolidAccessor((x: unknown) => x)).toBe(false)
      expect(isSolidAccessor((x = 1) => x)).toBe(false)
      expect(isSolidAccessor((...args: unknown[]) => args)).toBe(false)
      expect(isSolidAccessor(function renderSlot() {})).toBe(false)

      // Non-functions
      expect(isSolidAccessor(null)).toBe(false)
      expect(isSolidAccessor(undefined)).toBe(false)
      expect(isSolidAccessor({})).toBe(false)

      disposeRoot()
    })
  })
})
