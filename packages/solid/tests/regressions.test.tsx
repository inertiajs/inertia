import { http, HttpResponseError, Page, router } from '@inertiajs/core'
import { JSX, render } from '@solidjs/web'
import {
  $PROXY,
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  createStore,
  flush,
  For,
  isStatic,
  merge,
  omit,
  onSettled,
  Show,
} from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  App,
  Deferred,
  Form,
  InfiniteScroll,
  Link,
  resetLayoutProps,
  setLayoutProps,
  useForm,
  useHttp,
  usePage,
  useRemember,
  WhenVisible,
} from '../src'
import { __resetRouterStateForTests } from '../src/App'
import { cloneFormData } from '../src/cloneFormData'

function makePage(overrides: Partial<Page> = {}): Page {
  return {
    component: 'Home',
    props: { errors: {}, title: 'Initial Title', count: 1 },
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

describe('Regression tests for SolidJS 2.0 & Inertia v3 hardening', () => {
  let container: HTMLDivElement
  let dispose: (() => void) | undefined

  afterEach(() => {
    dispose?.()
    dispose = undefined
    __resetRouterStateForTests()
    container?.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('keeps pageStore fine-grained: updating count or flash does not re-run unrelated title readers', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let titleReads = 0
    let countReads = 0
    let flashReads = 0

    let capturedOnFlash: ((flash: Record<string, unknown>) => void) | undefined
    let capturedSwap: ((args: any) => Promise<void>) | undefined

    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
      capturedOnFlash = options.onFlash
    })

    function FineGrainedPage() {
      const page = usePage<{ title: string; count: number }>()
      const titleMemo = createMemo(() => {
        titleReads += 1
        return page.props.title
      })
      const countMemo = createMemo(() => {
        countReads += 1
        return page.props.count
      })
      const flashMemo = createMemo(() => {
        flashReads += 1
        return (page.flash as any)?.notice ?? ''
      })

      return (
        <div>
          <span data-testid="title">{titleMemo()}</span>
          <span data-testid="count">{countMemo()}</span>
          <span data-testid="flash">{flashMemo()}</span>
        </div>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({ props: { errors: {}, title: 'Stable', count: 1 } })}
          initialComponent={FineGrainedPage}
          resolveComponent={() => FineGrainedPage}
        />
      ),
      container,
    )
    flush()

    expect(titleReads).toBe(1)
    expect(countReads).toBe(1)
    expect(flashReads).toBe(1)

    // Trigger flash update: only flashMemo should re-run
    capturedOnFlash?.({ notice: 'Saved!' })
    flush()
    expect(container.querySelector('[data-testid="flash"]')?.textContent).toBe('Saved!')
    expect(flashReads).toBe(2)
    expect(titleReads).toBe(1)
    expect(countReads).toBe(1)

    // Partial reload updating only `count`: titleMemo must NOT re-run
    await capturedSwap?.({
      component: FineGrainedPage,
      page: makePage({ props: { errors: {}, title: 'Stable', count: 2 }, flash: { notice: 'Saved!' } }),
      preserveState: true,
    })
    flush()
    expect(container.querySelector('[data-testid="count"]')?.textContent).toBe('2')
    expect(countReads).toBe(2)
    expect(titleReads).toBe(1)
  })

  it('does not misclassify or double-execute arrow-function layouts that conditionally defer props.children', () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.spyOn(router, 'init').mockImplementation(() => {})

    const [isAuthenticated, setIsAuthenticated] = createSignal(false)
    let layoutExecutions = 0

    // Standard arrow-function component that does NOT read props.children on initial render
    const AuthGateLayout = (props: { children?: JSX.Element }) => {
      layoutExecutions += 1
      return (
        <div data-testid="layout-shell">
          <Show when={isAuthenticated()} fallback={<div data-testid="login-gate">Please log in</div>}>
            {props.children}
          </Show>
        </div>
      )
    }

    function DashboardPage() {
      return <main data-testid="dashboard-page">Dashboard Content</main>
    }
    ;(DashboardPage as any).layout = AuthGateLayout

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'Dashboard' })}
          initialComponent={DashboardPage}
          resolveComponent={() => DashboardPage}
        />
      ),
      container,
    )
    flush()

    expect(layoutExecutions).toBe(1)
    expect(container.querySelector('[data-testid="login-gate"]')?.textContent).toBe('Please log in')
    expect(container.querySelector('[data-testid="dashboard-page"]')).toBeNull()

    // Flip auth signal: props.children must now render the page cleanly
    setIsAuthenticated(true)
    flush()

    expect(layoutExecutions).toBe(1)
    expect(container.querySelector('[data-testid="dashboard-page"]')?.textContent).toBe('Dashboard Content')
  })

  it('throws a clear error when usePage() is called outside <App>', () => {
    createRoot((cleanup) => {
      try {
        expect(() => usePage()).toThrow('usePage must be used within the Inertia component')
      } finally {
        cleanup()
      }
    })
  })

  it('keeps useForm data fine-grained: updating email does not re-run name readers', () => {
    let nameReads = 0
    let emailReads = 0

    const { form, nameMemo, emailMemo, cleanup } = createRoot((disposeRoot) => {
      const f = useForm({ name: 'Alice', email: 'alice@example.com' })
      const nMemo = createMemo(() => {
        nameReads += 1
        return f.data.name
      })
      const eMemo = createMemo(() => {
        emailReads += 1
        return f.data.email
      })
      return { form: f, nameMemo: nMemo, emailMemo: eMemo, cleanup: disposeRoot }
    })

    try {
      expect(nameMemo()).toBe('Alice')
      expect(emailMemo()).toBe('alice@example.com')
      expect(nameReads).toBe(1)
      expect(emailReads).toBe(1)

      // Update only email outside owned scope
      form.setData('email', 'bob@example.com')
      flush()

      expect(emailMemo()).toBe('bob@example.com')
      expect(nameMemo()).toBe('Alice')
      expect(emailReads).toBe(2)
      expect(nameReads).toBe(1)
      expect(form.isDirty).toBe(true)

      // Synchronous chained setData calls both apply
      form.setData('name', 'Bob')
      form.setData('email', 'bob2@example.com')
      flush()
      expect(form.data.name).toBe('Bob')
      expect(form.data.email).toBe('bob2@example.com')
    } finally {
      cleanup()
    }
  })

  it('useRemember merges initial defaults under restored state and strips nested dot-notation dontRemember keys', () => {
    const remembered = new Map<string, unknown>()
    vi.spyOn(router, 'remember').mockImplementation((data: unknown, key = 'default') => {
      remembered.set(key, data)
    })
    vi.spyOn(router, 'restore').mockImplementation((key = 'default') => remembered.get(key))

    // 1. Mount first form, configure nested dontRemember, modify state outside owned scope
    const first = createRoot((disposeRoot) => {
      const f = useForm('AccountForm', {
        name: 'Alice',
        password: '',
        user: { email: 'a@b.com', secret: '' },
      }).dontRemember('password', 'user.secret')
      return { form: f, cleanup: disposeRoot }
    })

    try {
      first.form.setData('password', 'top-secret')
      first.form.setData('user.secret', 'nested-secret')
      flush()

      const saved = remembered.get('AccountForm:data') as Record<string, any>
      expect(saved.name).toBe('Alice')
      expect('password' in saved).toBe(false)
      expect(saved.user.email).toBe('a@b.com')
      expect('secret' in saved.user).toBe(false)

      // Imperative dontRemember after mount reactively updates history.state
      first.form.dontRemember('password', 'user.secret', 'name')
      flush()
      const savedAfter = remembered.get('AccountForm:data') as Record<string, any>
      expect('name' in savedAfter).toBe(false)
    } finally {
      first.cleanup()
    }

    // 2. Simulate Back navigation restoring remembered state: excluded keys must default to initialState (isDirty === false)
    remembered.set('AccountForm:data', { name: 'Alice', user: { email: 'a@b.com' } })
    const second = createRoot((disposeRoot) => {
      const f = useForm('AccountForm', {
        name: 'Alice',
        password: '',
        user: { email: 'a@b.com', secret: '' },
      })
      return { form: f, cleanup: disposeRoot }
    })

    try {
      flush()
      expect(second.form.data.password).toBe('')
      expect(second.form.data.user.secret).toBe('')
      expect(second.form.isDirty).toBe(false)
    } finally {
      second.cleanup()
    }
  })

  it('forwards onBeforeUpdate in <Form> without leaking it to the DOM and cleans up dirty timer on unmount', () => {
    vi.useFakeTimers()
    container = document.createElement('div')
    document.body.appendChild(container)

    const postSpy = vi.spyOn(router, 'post').mockImplementation(() => {})
    const onBeforeUpdate = vi.fn()

    dispose = render(
      () => (
        <Form action="/users" method="post" onBeforeUpdate={onBeforeUpdate}>
          <input name="name" value="Alice" />
          <button type="submit">Submit</button>
        </Form>
      ),
      container,
    )
    flush()

    const formEl = container.querySelector('form')!
    expect(formEl.hasAttribute('onBeforeUpdate')).toBe(false)
    expect(formEl.hasAttribute('onbeforeupdate')).toBe(false)

    formEl.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(postSpy).toHaveBeenCalledTimes(1)
    const options = postSpy.mock.calls[0][2] as any
    expect(options.onBeforeUpdate).toBe(onBeforeUpdate)

    // Dispatch input event (schedules setTimeout(..., 0)) then unmount before timer fires
    const inputEl = formEl.querySelector('input')!
    inputEl.value = 'Bob'
    inputEl.dispatchEvent(new Event('input', { bubbles: true }))
    dispose()
    dispose = undefined

    expect(() => vi.runAllTimers()).not.toThrow()
  })

  it('forwards onBeforeUpdate in <Link> and supports polymorphic generic custom components', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    const visitSpy = vi.spyOn(router, 'visit').mockImplementation(() => {})
    const onBeforeUpdate = vi.fn()

    function CustomButton(props: { customLabel: string; href?: string; onClick?: any; children?: JSX.Element }) {
      return (
        <button data-testid="custom-link-btn" data-label={props.customLabel} onClick={props.onClick}>
          {props.children}
        </button>
      )
    }

    dispose = render(
      () => (
        <div>
          <Link href="/dashboard" onBeforeUpdate={onBeforeUpdate} data-testid="plain-link">
            Dashboard
          </Link>
          <Link as={CustomButton} customLabel="Primary" href="/profile">
            Profile
          </Link>
        </div>
      ),
      container,
    )
    flush()

    const anchor = container.querySelector('[data-testid="plain-link"]') as HTMLAnchorElement
    expect(anchor.hasAttribute('onBeforeUpdate')).toBe(false)
    expect(anchor.hasAttribute('onbeforeupdate')).toBe(false)

    anchor.click()
    expect(visitSpy).toHaveBeenCalledTimes(1)
    expect((visitSpy.mock.calls[0][1] as any).onBeforeUpdate).toBe(onBeforeUpdate)

    const customBtn = container.querySelector('[data-testid="custom-link-btn"]') as HTMLButtonElement
    expect(customBtn.getAttribute('data-label')).toBe('Primary')
    customBtn.click()
    expect(visitSpy).toHaveBeenCalledTimes(2)
    expect(visitSpy.mock.calls[1][0]).toBe('/profile')
  })

  it('toggles InfiniteScroll reverse without unmounting child DOM nodes or recreating child state', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )

    const [reverse, setReverse] = createSignal(false)
    let childMounts = 0

    function StatefulChild() {
      childMounts += 1
      return <div data-testid="stable-child">Child #{childMounts}</div>
    }

    function ReversePage() {
      return (
        <InfiniteScroll
          data="messages"
          reverse={reverse()}
          previous={() => <div data-testid="prev-slot">Prev</div>}
          next={() => <div data-testid="next-slot">Next</div>}
        >
          <StatefulChild />
        </InfiniteScroll>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: { errors: {}, messages: { data: [] } },
            scrollProps: {
              messages: {
                pageName: 'page',
                currentPage: 1,
                previousPage: null,
                nextPage: 2,
                reset: false,
              },
            },
          })}
          initialComponent={ReversePage}
          resolveComponent={() => ReversePage}
        />
      ),
      container,
    )
    flush()
    flush()

    const childNodeBefore = container.querySelector('[data-testid="stable-child"]')
    expect(childNodeBefore).not.toBeNull()
    expect(childMounts).toBe(1)

    // Verify order before reverse: prev-slot comes before next-slot
    const prevNode = container.querySelector('[data-testid="prev-slot"]')!
    const nextNode = container.querySelector('[data-testid="next-slot"]')!
    expect(Boolean(prevNode.compareDocumentPosition(nextNode) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)

    // Toggle reverse: DOM order flips, but child node identity and mount count are preserved
    setReverse(true)
    flush()

    const childNodeAfter = container.querySelector('[data-testid="stable-child"]')
    expect(childNodeAfter).toBe(childNodeBefore)
    expect(childMounts).toBe(1)
    expect(Boolean(nextNode.compareDocumentPosition(prevNode) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
  })

  it('does not let an earlier useForm onFinish clobber a newer overlapping submit cancelToken', () => {
    const callbacks: Array<any> = []
    vi.spyOn(router, 'post').mockImplementation((_url, _data, options) => {
      callbacks.push(options)
    })

    const cancel1 = vi.fn()
    const cancel2 = vi.fn()

    const { form, cleanup } = createRoot((disposeRoot) => ({
      form: useForm({ title: 'First' }),
      cleanup: disposeRoot,
    }))

    try {
      form.post('/posts')
      callbacks[0].onCancelToken({ cancel: cancel1 })

      form.post('/posts')
      callbacks[1].onCancelToken({ cancel: cancel2 })

      // First request finishes after second request started
      callbacks[0].onFinish({} as any)

      // Calling form.cancel() must still cancel the active second request
      form.cancel()
      expect(cancel1).not.toHaveBeenCalled()
      expect(cancel2).toHaveBeenCalledTimes(1)
    } finally {
      cleanup()
    }
  })

  it('attaches the request url to HttpResponseError in useHttp', async () => {
    const mockClient = {
      request: vi.fn().mockResolvedValue({
        status: 500,
        data: 'Internal Server Error',
        headers: {},
      }),
    }
    vi.spyOn(http, 'getClient').mockReturnValue(mockClient as any)

    const { req, cleanup } = createRoot((disposeRoot) => ({
      req: useHttp({ name: 'Alice' }),
      cleanup: disposeRoot,
    }))

    let caught: unknown
    try {
      try {
        await req.post('/api/users')
      } catch (err) {
        caught = err
      }
    } finally {
      cleanup()
    }

    expect(caught).toBeInstanceOf(HttpResponseError)
    expect((caught as HttpResponseError).url).toBe('/api/users')
  })

  it('preserves non-plain-object values in useRemember without crashing', () => {
    vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockReturnValue(['a', 'b'])

    createRoot((cleanup) => {
      try {
        const [items] = useRemember<string[]>(['default'], 'items-key')
        expect(items()).toEqual(['a', 'b'])
      } finally {
        cleanup()
      }
    })
  })

  it('supports Solid 2.0 merge() and omit() inside arrow-function LayoutComponents', () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.spyOn(router, 'init').mockImplementation(() => {})

    const MergedLayout = (props: { title?: string; role?: string; children?: JSX.Element }) => {
      const merged = merge({ title: 'Fallback' }, props)
      const rest = omit(props, 'children', 'title')
      return (
        <main data-testid="merged-layout" data-role={(rest as any).role ?? ''}>
          <h1 data-testid="merged-title">{merged.title}</h1>
          {props.children}
        </main>
      )
    }

    function PageWithMergedLayout() {
      return <p data-testid="merged-child">Body</p>
    }
    ;(PageWithMergedLayout as any).layout = [MergedLayout]

    dispose = render(
      () => (
        <App
          initialPage={makePage({ props: { errors: {}, title: 'Dashboard', role: 'admin' } })}
          initialComponent={PageWithMergedLayout}
          resolveComponent={() => PageWithMergedLayout}
        />
      ),
      container,
    )
    flush()

    expect(container.querySelector('[data-testid="merged-title"]')?.textContent).toBe('Dashboard')
    expect(container.querySelector('[data-testid="merged-layout"]')?.getAttribute('data-role')).toBe('admin')
    expect(container.querySelector('[data-testid="merged-child"]')?.textContent).toBe('Body')
  })

  it('keeps defaultLayout mounted without remounting when navigating between LayoutCallback pages', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    let outerMounts = 0
    function PersistentOuter(props: { heading?: string; children?: JSX.Element }) {
      outerMounts += 1
      return (
        <div data-testid="outer-shell" data-mounts={String(outerMounts)}>
          <header data-testid="outer-heading">{props.heading}</header>
          {props.children}
        </div>
      )
    }

    function PageA() {
      return <section data-testid="cb-page">Page A</section>
    }
    ;(PageA as any).layout = (props: Record<string, any>) => ({ heading: 'A:' + props.title })

    function PageB() {
      return <section data-testid="cb-page">Page B</section>
    }
    ;(PageB as any).layout = (props: Record<string, any>) => ({ heading: 'B:' + props.title })

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageA', props: { errors: {}, title: 'One' } })}
          initialComponent={PageA}
          resolveComponent={() => PageB}
          defaultLayout={() => PersistentOuter}
        />
      ),
      container,
    )
    flush()

    expect(outerMounts).toBe(1)
    expect(container.querySelector('[data-testid="outer-heading"]')?.textContent).toBe('A:One')

    await capturedSwap?.({
      component: PageB,
      page: makePage({ component: 'PageB', props: { errors: {}, title: 'Two' } }),
      preserveState: false,
    })
    flush()

    expect(outerMounts).toBe(1)
    expect(container.querySelector('[data-testid="outer-heading"]')?.textContent).toBe('B:Two')
    expect(container.querySelector('[data-testid="cb-page"]')?.textContent).toBe('Page B')
  })

  it('excludes fields on initial mount flush when .dontRemember() is chained in setup', () => {
    const remembered = new Map<string, unknown>()
    vi.spyOn(router, 'remember').mockImplementation((data: unknown, key = 'default') => {
      remembered.set(key, data)
    })
    vi.spyOn(router, 'restore').mockReturnValue(undefined)

    const { cleanup } = createRoot((disposeRoot) => {
      useForm('LoginForm', { email: 'a@b.com', password: 'secret' }).dontRemember('password')
      return { cleanup: disposeRoot }
    })

    try {
      flush()
      const saved = remembered.get('LoginForm:data') as Record<string, unknown>
      expect(saved).toEqual({ email: 'a@b.com' })
      expect('password' in saved).toBe(false)
    } finally {
      cleanup()
    }
  })

  it('preserves File/Blob/Date identity, lastModified, isDirty, and fine-grained reactivity in useForm', async () => {
    const file = new File(['hello world'], 'doc.txt', { type: 'text/plain', lastModified: 1700000000000 })
    const dob = new Date('2026-01-01T00:00:00Z')
    let avatarReads = 0
    let dobReads = 0

    const { form, avatarMemo, dobMemo, cleanup } = createRoot((disposeRoot) => {
      const f = useForm({ name: 'Alice', avatar: file, dob })
      const aMemo = createMemo(() => {
        avatarReads += 1
        return f.data.avatar
      })
      const dMemo = createMemo(() => {
        dobReads += 1
        return f.data.dob
      })
      return { form: f, avatarMemo: aMemo, dobMemo: dMemo, cleanup: disposeRoot }
    })

    try {
      const initialDob = dobMemo()
      expect(avatarMemo()).toBe(file)
      expect(initialDob).toEqual(dob)
      expect(form.data.avatar.lastModified).toBe(1700000000000)
      expect(form.isDirty).toBe(false)
      expect(form.data.avatar.size).toBe(11)
      expect(form.data.avatar.name).toBe('doc.txt')

      form.setData('name', 'Bob')
      flush()

      expect(form.isDirty).toBe(true)
      expect(avatarMemo()).toBe(file)
      expect(dobMemo()).toBe(initialDob)
      expect(avatarReads).toBe(1)
      expect(dobReads).toBe(1)

      form.reset()
      flush()
      expect(form.isDirty).toBe(false)
    } finally {
      cleanup()
    }
  })

  it('ignores prototype-special keys when merging restored state in useRemember', () => {
    vi.spyOn(router, 'remember').mockImplementation(() => {})
    const restoredWithProto = JSON.parse('{"name":"Bob","__proto__":{"isAdmin":true}}')
    vi.spyOn(router, 'restore').mockReturnValue(restoredWithProto)

    createRoot((cleanup) => {
      try {
        const [state] = useRemember({ name: 'Alice' }, 'proto-test', undefined, true)
        const value = state() as Record<string, unknown>
        expect(value.name).toBe('Bob')
        expect(Object.getPrototypeOf(value)).toBe(Object.prototype)
        expect((value as any).isAdmin).toBeUndefined()
      } finally {
        cleanup()
      }
    })
  })

  it('allows a LayoutCallback returning null to opt out of defaultLayout and later switch to a layout', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    function DefaultShell(props: { children?: JSX.Element }) {
      return <div data-testid="default-shell">{props.children}</div>
    }

    function CustomShell(props: { children?: JSX.Element }) {
      return <section data-testid="custom-shell">{props.children}</section>
    }

    function OptOutPage() {
      return <p data-testid="opt-out-body">Content</p>
    }
    ;(OptOutPage as any).layout = (props: Record<string, any>) => (props.useCustom ? CustomShell : null)

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'OptOutPage', props: { errors: {}, useCustom: false } })}
          initialComponent={OptOutPage}
          resolveComponent={() => OptOutPage}
          defaultLayout={() => DefaultShell}
        />
      ),
      container,
    )
    flush()

    expect(container.querySelector('[data-testid="default-shell"]')).toBeNull()
    expect(container.querySelector('[data-testid="custom-shell"]')).toBeNull()
    expect(container.querySelector('[data-testid="opt-out-body"]')?.textContent).toBe('Content')

    await capturedSwap?.({
      component: OptOutPage,
      page: makePage({ component: 'OptOutPage', props: { errors: {}, useCustom: true } }),
      preserveState: false,
    })
    flush()

    expect(container.querySelector('[data-testid="default-shell"]')).toBeNull()
    expect(container.querySelector('[data-testid="custom-shell"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="opt-out-body"]')?.textContent).toBe('Content')
  })

  it('passes function-only props returned from LayoutCallback to defaultLayout without invoking them as components', () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.spyOn(router, 'init').mockImplementation(() => {})

    const onSaveSpy = vi.fn()

    function DefaultShell(props: { onSave?: () => void; children?: JSX.Element }) {
      return (
        <div data-testid="fn-props-shell">
          <button type="button" data-testid="save-btn" onClick={() => props.onSave?.()}>
            Save
          </button>
          {props.children}
        </div>
      )
    }

    function ActionPage() {
      return <p data-testid="action-body">Editor</p>
    }
    ;(ActionPage as any).layout = () => ({ onSave: onSaveSpy })

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'ActionPage', props: { errors: {} } })}
          initialComponent={ActionPage}
          resolveComponent={() => ActionPage}
          defaultLayout={() => DefaultShell}
        />
      ),
      container,
    )
    flush()

    expect(onSaveSpy).not.toHaveBeenCalled()
    expect(container.querySelector('[data-testid="fn-props-shell"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="action-body"]')?.textContent).toBe('Editor')

    ;(container.querySelector('[data-testid="save-btn"]') as HTMLButtonElement).click()
    expect(onSaveSpy).toHaveBeenCalledTimes(1)
  })

  it('reactively re-persists useForm when dontRemember is called inside createEffect apply or onSettled', () => {
    const remembered = new Map<string, unknown>()
    vi.spyOn(router, 'remember').mockImplementation((data: unknown, key = 'default') => {
      remembered.set(key, data)
    })
    vi.spyOn(router, 'restore').mockReturnValue(undefined)

    const [hideSecret, setHideSecret] = createSignal(false)
    let settleCallbackTriggered = false

    const { cleanup } = createRoot((disposeRoot) => {
      const form = useForm('EffectForm', { email: 'a@b.com', secret: 's1', token: 't1' })
      createEffect(
        () => hideSecret(),
        (shouldHide) => {
          if (shouldHide) {
            form.dontRemember('secret')
          }
        },
      )
      onSettled(() => {
        if (!settleCallbackTriggered) {
          settleCallbackTriggered = true
          form.dontRemember('token')
        }
      })
      return { cleanup: disposeRoot }
    })

    try {
      flush()
      flush()
      expect(remembered.get('EffectForm:data')).toEqual({ email: 'a@b.com', secret: 's1' })

      setHideSecret(true)
      flush()
      flush()
      expect(remembered.get('EffectForm:data')).toEqual({ email: 'a@b.com', token: 't1' })
    } finally {
      cleanup()
    }
  })

  it('supports Solid 2.0 merge() and omit() in Page components without STRICT_READ_UNTRACKED warnings', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    let staticChecks = { raw: true, omitted: true, mergedExtra: false }

    function MergedPage(props: { title?: string; role?: string; extra?: string }) {
      const merged = merge({ title: 'Fallback', extra: 'yes' }, props)
      const rest = omit(props, 'title')
      staticChecks = {
        raw: isStatic(props, 'title'),
        omitted: isStatic(rest, 'role'),
        mergedExtra: isStatic(merged, 'extra'),
      }
      const keys = createMemo(() => Object.keys(props).sort().join(','))
      return (
        <article data-testid="page-merged" data-role={(rest as any).role ?? ''} data-keys={keys()}>
          <h1 data-testid="page-merged-title">{merged.title}</h1>
        </article>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'MergedPage', props: { errors: {}, title: 'Hello', role: 'editor' } })}
          initialComponent={MergedPage}
          resolveComponent={() => MergedPage}
        />
      ),
      container,
    )
    flush()

    expect(staticChecks).toEqual({ raw: false, omitted: false, mergedExtra: true })
    expect(container.querySelector('[data-testid="page-merged-title"]')?.textContent).toBe('Hello')
    expect(container.querySelector('[data-testid="page-merged"]')?.getAttribute('data-role')).toBe('editor')
    expect(container.querySelector('[data-testid="page-merged"]')?.getAttribute('data-keys')).toBe('errors,role,title')

    await capturedSwap?.({
      component: MergedPage,
      page: makePage({
        component: 'MergedPage',
        props: { errors: {}, title: 'Updated', role: 'admin', extra: 'custom' },
      }),
      preserveState: true,
    })
    flush()

    expect(container.querySelector('[data-testid="page-merged-title"]')?.textContent).toBe('Updated')
    expect(container.querySelector('[data-testid="page-merged"]')?.getAttribute('data-role')).toBe('admin')
    expect(container.querySelector('[data-testid="page-merged"]')?.getAttribute('data-keys')).toBe(
      'errors,extra,role,title',
    )

    const strictWarnings = warnSpy.mock.calls.filter((args) => args.join(' ').includes('STRICT_READ_UNTRACKED'))
    expect(strictWarnings).toHaveLength(0)
  })

  it('supports Solid 2.0 merge() and omit() in anonymous or minified arrow LayoutComponents', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    // Lowercase name simulates minified production builds (`const e = (t) => ...`) and `export default (props) => ...`
    const e = (t: { children?: any; title?: string; extra?: string }) => {
      const merged = merge({ extra: 'yes' }, t)
      const rest = omit(t, 'children')
      return (
        <div data-testid="anon-layout" data-extra={merged.extra} data-title={(rest as any).title ?? ''}>
          {t.children}
        </div>
      )
    }

    const PageA: any = () => <span data-testid="anon-page">Page A</span>
    PageA.layout = [e]

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageA', props: { errors: {}, title: 'Hello' } })}
          initialComponent={PageA}
          resolveComponent={() => PageA}
        />
      ),
      container,
    )
    flush()

    const layoutEl = container.querySelector('[data-testid="anon-layout"]')
    expect(layoutEl?.getAttribute('data-extra')).toBe('yes')
    expect(layoutEl?.getAttribute('data-title')).toBe('Hello')
    expect(container.querySelector('[data-testid="anon-page"]')?.textContent).toBe('Page A')

    await capturedSwap?.({
      component: PageA,
      page: makePage({ component: 'PageA', props: { errors: {}, title: 'Updated' } }),
      preserveState: true,
    })
    flush()
    expect(layoutEl?.getAttribute('data-title')).toBe('Updated')
  })

  it('preserves persistent anonymous arrow layout when switching from defaultLayout to explicit Page.layout', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    let layoutMounts = 0
    const e = (t: { children?: any }) => {
      layoutMounts++
      return <div data-testid="shared-anon-layout">{t.children}</div>
    }

    const PageA: any = () => <span data-testid="shared-page">A</span>
    const PageB: any = () => <span data-testid="shared-page">B</span>
    PageB.layout = e

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageA', props: { errors: {} } })}
          initialComponent={PageA}
          defaultLayout={() => e}
          resolveComponent={(name) => (name === 'PageA' ? PageA : PageB)}
        />
      ),
      container,
    )
    flush()

    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="shared-page"]')?.textContent).toBe('A')

    await capturedSwap?.({
      component: PageB,
      page: makePage({ component: 'PageB', props: { errors: {} } }),
      preserveState: false,
    })
    flush()

    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="shared-page"]')?.textContent).toBe('B')
  })

  it('preserves File lastModified in page props during swaps', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    const file = new File(['hello'], 'note.txt', { type: 'text/plain', lastModified: 123456 })
    let seenFile: File | undefined

    function FilePage(props: { upload?: File }) {
      createEffect(
        () => props.upload,
        (f) => {
          seenFile = f
        },
      )
      return <div data-testid="file-page">{props.upload?.name ?? ''}</div>
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'FilePage', props: { errors: {} } })}
          initialComponent={FilePage}
          resolveComponent={() => FilePage}
        />
      ),
      container,
    )
    flush()

    await capturedSwap?.({
      component: FilePage,
      page: makePage({ component: 'FilePage', props: { errors: {}, upload: file } }),
      preserveState: true,
    })
    flush()

    expect(seenFile).toBeInstanceOf(File)
    expect(seenFile?.lastModified).toBe(123456)
  })

  it('isolates useForm internal dataRef when caller mutates an object passed to setData(obj)', () => {
    let formRef: any
    const { cleanup } = createRoot((disposeRoot) => {
      formRef = useForm({ name: 'initial' })
      return { cleanup: disposeRoot }
    })

    try {
      const payload = { name: 'first' }
      formRef.setData(payload)
      flush()
      expect(formRef.data.name).toBe('first')

      // Mutate caller's object after setData(payload)
      payload.name = 'mutated-externally'
      formRef.setDefaults()
      flush()
      expect(formRef.isDirty).toBe(false)
      expect(formRef.data.name).toBe('first')
    } finally {
      cleanup()
    }
  })

  it('does not resurrect intentionally deleted keys in standalone useRemember', () => {
    const remembered = new Map<string, unknown>()
    vi.spyOn(router, 'remember').mockImplementation((data: unknown, key = 'default') => {
      remembered.set(key, data)
    })
    vi.spyOn(router, 'restore').mockImplementation((key = 'default') => remembered.get(key))

    remembered.set('dict-key', { a: 1 })
    let restoredVal: Record<string, number> | undefined

    const { cleanup } = createRoot((disposeRoot) => {
      const [state] = useRemember<Record<string, number>>({ a: 1, b: 2 }, 'dict-key')
      restoredVal = state()
      return { cleanup: disposeRoot }
    })

    try {
      flush()
      expect(restoredVal).toEqual({ a: 1 })
    } finally {
      cleanup()
    }
  })

  it('recognizes merge(defaults, props), $-prefixed params, default params, PascalCase LayoutFunctions, and non-flat defaultLayout', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    // Case 1: merge(defaults, props) without direct props.children read
    function BaseShell(props: { children?: any; title?: string; sidebar?: boolean }) {
      return (
        <div data-testid="base-shell" data-sidebar={String(props.sidebar)} data-title={props.title ?? ''}>
          {props.children}
        </div>
      )
    }
    const e = (t: any) => <BaseShell {...merge({ sidebar: true }, t)} />
    const PageMerge: any = () => <span data-testid="merge-body">Merge Body</span>
    PageMerge.layout = [e]

    // Case 2: $-prefixed minified parameter
    const dollarLayout = ($: any) => <section data-testid="dollar-layout">{$.children}</section>
    const PageDollar: any = () => <span data-testid="dollar-body">Dollar Body</span>
    PageDollar.layout = dollarLayout

    // Case 3: PascalCase LayoutFunction calling page()
    const WithShell = (page: () => any) => <div data-testid="pascal-fn-layout">{page()}</div>
    const PageFn: any = () => <span data-testid="pascal-fn-body">Fn Body</span>
    PageFn.layout = WithShell

    // Case 4: Non-flat defaultLayout ({ component, props }) -> explicit Page.layout without remount
    let sharedMounts = 0
    const sharedAnon = (p: any) => {
      sharedMounts++
      return (
        <div data-testid="nonflat-layout" data-heading={p.heading ?? ''}>
          {p.children}
        </div>
      )
    }
    const PageDefaultA: any = () => <span data-testid="nonflat-body">A</span>
    const PageDefaultB: any = () => <span data-testid="nonflat-body">B</span>
    PageDefaultB.layout = sharedAnon

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageMerge', props: { errors: {}, title: 'Dash' } })}
          initialComponent={PageMerge}
          defaultLayout={() => ({ component: sharedAnon, props: { heading: 'FromDefault' } })}
          resolveComponent={(name) => {
            if (name === 'PageMerge') return PageMerge
            if (name === 'PageDollar') return PageDollar
            if (name === 'PageFn') return PageFn
            if (name === 'PageDefaultA') return PageDefaultA
            return PageDefaultB
          }}
        />
      ),
      container,
    )
    flush()

    expect(container.querySelector('[data-testid="base-shell"]')?.getAttribute('data-sidebar')).toBe('true')
    expect(container.querySelector('[data-testid="base-shell"]')?.getAttribute('data-title')).toBe('Dash')
    expect(container.querySelector('[data-testid="merge-body"]')?.textContent).toBe('Merge Body')

    await capturedSwap?.({
      component: PageDollar,
      page: makePage({ component: 'PageDollar', props: { errors: {} } }),
      preserveState: false,
    })
    flush()
    expect(container.querySelector('[data-testid="dollar-layout"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="dollar-body"]')?.textContent).toBe('Dollar Body')

    await capturedSwap?.({
      component: PageFn,
      page: makePage({ component: 'PageFn', props: { errors: {} } }),
      preserveState: false,
    })
    flush()
    expect(container.querySelector('[data-testid="pascal-fn-layout"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="pascal-fn-body"]')?.textContent).toBe('Fn Body')

    await capturedSwap?.({
      component: PageDefaultA,
      page: makePage({ component: 'PageDefaultA', props: { errors: {} } }),
      preserveState: false,
    })
    flush()
    expect(sharedMounts).toBe(1)

    await capturedSwap?.({
      component: PageDefaultB,
      page: makePage({ component: 'PageDefaultB', props: { errors: {} } }),
      preserveState: false,
    })
    flush()
    expect(sharedMounts).toBe(1)
    expect(container.querySelector('[data-testid="nonflat-body"]')?.textContent).toBe('B')
  })

  it('isolates useForm dataRef and defaultsRef when mutating objects passed to setData(key, obj) and setDefaults(key, obj)', () => {
    let formRef: any
    const { cleanup } = createRoot((disposeRoot) => {
      formRef = useForm({ profile: { city: 'NYC' } })
      return { cleanup: disposeRoot }
    })

    try {
      const nextProfile = { city: 'Boston' }
      formRef.setData('profile', nextProfile)
      flush()
      nextProfile.city = 'Miami'

      // dataStore and dataRef must stay isolated from external mutation
      expect(formRef.data.profile.city).toBe('Boston')
      formRef.setDefaults()
      flush()
      expect(formRef.isDirty).toBe(false)

      const defaultProfile = { city: 'Seattle' }
      formRef.setDefaults('profile', defaultProfile)
      defaultProfile.city = 'LA'
      formRef.reset()
      flush()
      expect(formRef.data.profile.city).toBe('Seattle')
    } finally {
      cleanup()
    }
  })

  it('preserves persistent simple and nested layouts across navigations with 2-arg (h, page) render functions', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    let outerMounts = 0
    let innerMounts = 0

    const OuterLayout = (props: { title?: string; children?: any }) => {
      outerMounts++
      const merged = merge({ title: 'Default' }, props)
      return (
        <div data-testid="outer-layout" data-title={merged.title}>
          {props.children}
        </div>
      )
    }

    const InnerLayout = (props: { children?: any }) => {
      innerMounts++
      return <section data-testid="inner-layout">{props.children}</section>
    }

    const PageA: any = () => <span data-testid="rf-page">Page A</span>
    PageA.layout = (h: any, page: any) => h(OuterLayout, { title: 'Custom' }, [h(InnerLayout, [page])])

    const PageB: any = () => <span data-testid="rf-page">Page B</span>
    PageB.layout = (h: any, page: any) => h(OuterLayout, { title: 'Custom' }, [h(InnerLayout, [page])])

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageA', props: { errors: {} } })}
          initialComponent={PageA}
          resolveComponent={(name) => (name === 'PageA' ? PageA : PageB)}
        />
      ),
      container,
    )
    flush()

    expect(outerMounts).toBe(1)
    expect(innerMounts).toBe(1)
    expect(container.querySelector('[data-testid="outer-layout"]')?.getAttribute('data-title')).toBe('Custom')
    expect(container.querySelector('[data-testid="rf-page"]')?.textContent).toBe('Page A')

    await capturedSwap?.({
      component: PageB,
      page: makePage({ component: 'PageB', props: { errors: {} } }),
      preserveState: false,
    })
    flush()

    // Both OuterLayout and InnerLayout must stay mounted (zero remounts) across PageA -> PageB
    expect(outerMounts).toBe(1)
    expect(innerMounts).toBe(1)
    expect(container.querySelector('[data-testid="rf-page"]')?.textContent).toBe('Page B')
  })

  it('preserves keyed array item identity on prepend in pageStore reconcile while allowing props.id changes', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    const capturedItems: unknown[] = []

    const ListPage: any = (props: { id?: number; users: { data: Array<{ id: number; name: string }> } }) => {
      createEffect(
        () => ({
          ids: props.users.data.map((u) => u.id),
          item31: props.users.data.find((u) => u.id === 31),
        }),
        ({ item31 }) => {
          if (item31) {
            capturedItems.push(item31)
          }
        },
      )
      return (
        <ul data-testid="user-list">
          {props.users.data.map((u) => (
            <li data-user-id={u.id}>{u.name}</li>
          ))}
        </ul>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            component: 'ListPage',
            props: {
              errors: {},
              id: 1,
              users: {
                data: [
                  { id: 31, name: 'User 31' },
                  { id: 32, name: 'User 32' },
                ],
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

    // Prepend page 2 items (16, 17) before page 3 items (31, 32)
    await capturedSwap?.({
      component: ListPage,
      page: makePage({
        component: 'ListPage',
        props: {
          errors: {},
          id: 1,
          users: {
            data: [
              { id: 16, name: 'User 16' },
              { id: 17, name: 'User 17' },
              { id: 31, name: 'User 31' },
              { id: 32, name: 'User 32' },
            ],
          },
        },
      }),
      preserveState: true,
    })
    flush()

    expect(capturedItems.length).toBeGreaterThanOrEqual(2)
    // User 31 must keep the exact same store proxy identity so <For> preserves its DOM node & dataset tags
    expect(capturedItems[0]).toBe(capturedItems[1])

    // Changing page.props.id must not throw
    await expect(
      capturedSwap?.({
        component: ListPage,
        page: makePage({
          component: 'ListPage',
          props: {
            errors: {},
            id: 2,
            users: { data: [] },
          },
        }),
        preserveState: false,
      }),
    ).resolves.toBeUndefined()
    flush()
  })

  it('unwraps Solid store proxies in cloneFormData when spreading form.data arrays into setData', () => {
    let formRef!: ReturnType<typeof useForm<{ items: Array<{ name: string }> }>>

    const cleanup = createRoot((disposeRoot) => {
      formRef = useForm({ items: [] as Array<{ name: string }> })
      return disposeRoot
    })

    try {
      formRef.setData('items', [...formRef.data.items, { name: '' }])
      formRef.setData('items', [...formRef.data.items, { name: '' }])

      const updatedItems = [...formRef.data.items]
      updatedItems[0] = { name: 'ab' }
      formRef.setData('items', updatedItems)

      const secondItems = [...formRef.data.items]
      secondItems[1] = { name: 'x' }
      formRef.setData('items', secondItems)
      flush()

      expect(formRef.data.items).toHaveLength(2)
      expect(formRef.data.items[0].name).toBe('ab')
      expect(formRef.data.items[1].name).toBe('x')

      const cloned = cloneFormData(formRef.data)
      expect(cloned).toEqual({ items: [{ name: 'ab' }, { name: 'x' }] })
      expect(cloned).not.toBe(formRef.data)
      expect(cloned.items[0]).not.toBe(formRef.data.items[0])
    } finally {
      cleanup()
    }
  })

  it('preserves persistent layouts for regular (non-arrow) 2-arg (h, page) render functions', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    let layoutMounts = 0
    const SiteLayout = (props: { children?: any }) => {
      layoutMounts++
      return <div data-testid="regular-rf-layout">{props.children}</div>
    }

    const PageA: any = () => <span data-testid="regular-rf-page">Page A</span>
    PageA.layout = function (h: any, page: any) {
      return h(SiteLayout, [page])
    }

    const PageB: any = () => <span data-testid="regular-rf-page">Page B</span>
    PageB.layout = function (h: any, page: any) {
      return h(SiteLayout, [page])
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageA', props: { errors: {} } })}
          initialComponent={PageA}
          resolveComponent={(name) => (name === 'PageA' ? PageA : PageB)}
        />
      ),
      container,
    )
    flush()

    expect(layoutMounts).toBe(1)

    await capturedSwap?.({
      component: PageB,
      page: makePage({ component: 'PageB', props: { errors: {} } }),
      preserveState: false,
    })
    flush()

    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="regular-rf-page"]')?.textContent).toBe('Page B')
  })

  it('handles circular and shared references across Solid store proxy boundaries in cloneFormData', () => {
    let store!: { parent?: unknown; shared?: { x: number } }
    let setStore!: (fn: (s: { parent?: unknown; shared?: { x: number } }) => void) => void

    const cleanup = createRoot((disposeRoot) => {
      ;[store, setStore] = createStore<{ parent?: unknown; shared?: { x: number } }>({})
      return disposeRoot
    })

    try {
      const shared = { x: 1 }
      const outer: Record<string, unknown> = { child: store, a: shared }
      setStore((s) => {
        s.parent = outer
        s.shared = shared
      })
      flush()

      const cloned = cloneFormData(outer) as any
      expect(cloned).not.toBe(outer)
      expect(cloned.child).not.toBe(store)
      expect(cloned.child.parent).toBe(cloned)
      expect(cloned.a).toEqual({ x: 1 })
      expect(cloned.a).toBe(cloned.child.shared)

      // Map/Set cycles & shared Map keys
      const sharedKey = { id: 1 }
      const m1 = new Map<unknown, unknown>()
      const m2 = new Map<unknown, unknown>([['back', m1]])
      m1.set('next', m2)
      m1.set(sharedKey, 'value')
      const set = new Set<unknown>()
      set.add(set)

      const graph = { sharedKey, m1, set }
      const clonedGraph = cloneFormData(graph)
      expect(clonedGraph.m1).not.toBe(m1)
      expect((clonedGraph.m1.get('next') as Map<unknown, unknown>).get('back')).toBe(clonedGraph.m1)
      expect(clonedGraph.m1.get(clonedGraph.sharedKey)).toBe('value')
      expect(clonedGraph.set.has(clonedGraph.set)).toBe(true)

      // Own __proto__ property safety & sparse array hole preservation
      const withProto = JSON.parse('{"__proto__":{"isAdmin":true},"ok":1}')
      const clonedProto = cloneFormData(withProto) as Record<string, unknown>
      expect(Object.getPrototypeOf(clonedProto)).toBe(Object.prototype)
      expect((clonedProto as any).isAdmin).toBeUndefined()
      expect(Object.prototype.hasOwnProperty.call(clonedProto, '__proto__')).toBe(true)

      const sparse: unknown[] = []
      sparse.length = 3
      sparse[1] = 'middle'
      const clonedSparse = cloneFormData(sparse)
      expect(clonedSparse.length).toBe(3)
      expect(0 in clonedSparse).toBe(false)
      expect(1 in clonedSparse).toBe(true)
      expect(clonedSparse[1]).toBe('middle')
      expect(2 in clonedSparse).toBe(false)

      // Custom class instance cycles & shared references across cloneDeepWith boundary
      class Node {
        child?: { parent: Node }
        list?: Node[]
      }
      class Box {
        b?: Box
      }
      const node = new Node()
      node.child = { parent: node }
      node.list = [node]
      const clonedNode = cloneFormData(node)
      expect(clonedNode).not.toBe(node)
      expect(clonedNode.child?.parent).toBe(clonedNode)
      expect(clonedNode.list?.[0]).toBe(clonedNode)

      const boxB = new Box()
      const boxA = new Box()
      boxA.b = boxB
      const clonedBoxes = cloneFormData({ a: boxA, b: boxB })
      expect(clonedBoxes.a.b).toBe(clonedBoxes.b)
    } finally {
      cleanup()
    }
  })

  it('re-runs only changed leaf effects on preserveState swaps with equal nested props', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    let effectACount = 0
    let effectBCount = 0

    const PreservePage: any = (props: { nestedA: { count: number }; nestedB: { date: number } }) => {
      createEffect(
        () => props.nestedA.count,
        () => {
          effectACount++
        },
      )
      createEffect(
        () => props.nestedB.date,
        () => {
          effectBCount++
        },
      )
      return (
        <div>
          <span data-testid="count-a">{props.nestedA.count}</span>
          <span data-testid="date-b">{props.nestedB.date}</span>
        </div>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            component: 'PreservePage',
            props: { errors: {}, nestedA: { count: 1 }, nestedB: { date: 1000 } },
          })}
          initialComponent={PreservePage}
          resolveComponent={() => PreservePage}
        />
      ),
      container,
    )
    flush()

    expect(effectACount).toBe(1)
    expect(effectBCount).toBe(1)

    await capturedSwap?.({
      component: PreservePage,
      page: makePage({
        component: 'PreservePage',
        props: { errors: {}, nestedA: { count: 1 }, nestedB: { date: 2000 } },
      }),
      preserveState: true,
    })
    flush()

    expect(effectACount).toBe(1)
    expect(effectBCount).toBe(2)
  })

  it('useRemember unwraps Solid 2.0 store proxies into structured-cloneable objects without excludeKeys', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    const rememberSpy = vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockReturnValue(undefined)

    const [store] = createStore({ query: 'solid', tags: ['v2'] })

    const TestComponent = () => {
      useRemember(store, 'search-filters')
      return <div />
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    expect(rememberSpy).toHaveBeenCalled()
    const persisted = rememberSpy.mock.calls[0][0]
    expect(() => structuredClone(persisted)).not.toThrow()
    expect(persisted).toEqual({ query: 'solid', tags: ['v2'] })
  })

  it('withPrecognition preserves restored rememberKey errors across setError and partial clearErrors', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockImplementation((key) => {
      if (key === 'precog-form:errors') {
        return { email: 'Email is already taken' }
      }
      return undefined
    })

    let formRef!: ReturnType<typeof useForm<{ email: string; name: string }>>

    const TestComponent = () => {
      formRef = useForm('precog-form', { email: '', name: '' }).withPrecognition('post', '/users')
      return (
        <div>
          <span data-testid="email-err">{formRef.errors.email ?? ''}</span>
          <span data-testid="name-err">{formRef.errors.name ?? ''}</span>
        </div>
      )
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    expect(container.querySelector('[data-testid="email-err"]')?.textContent).toBe('Email is already taken')

    formRef.clearErrors('name')
    flush()
    expect(formRef.errors.email).toBe('Email is already taken')

    formRef.setError('name', 'Name is required')
    flush()
    expect(formRef.errors.email).toBe('Email is already taken')
    expect(formRef.errors.name).toBe('Name is required')
  })

  it('unwrapped arrow-function LayoutComponent exposes $PROXY and reactive props across swaps', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation(({ swapComponent }) => {
      capturedSwap = swapComponent as (args: any) => Promise<void>
    })

    let sawProxy = false
    let propsStatic = true

    const ArrowLayout = (props: { title?: string; children?: JSX.Element }) => {
      sawProxy = $PROXY in props
      propsStatic = isStatic(props, 'title')
      return (
        <div>
          <span data-testid="layout-title">{props.title}</span>
          <div data-testid="layout-body">{props.children}</div>
        </div>
      )
    }

    const PageWithArrowLayout = () => <span>Body</span>
    PageWithArrowLayout.layout = ArrowLayout

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageWithArrowLayout', props: { errors: {}, title: 'First' } })}
          initialComponent={PageWithArrowLayout}
          resolveComponent={() => PageWithArrowLayout}
        />
      ),
      container,
    )
    flush()

    expect(sawProxy).toBe(true)
    expect(propsStatic).toBe(false)
    expect(container.querySelector('[data-testid="layout-title"]')?.textContent).toBe('First')

    await capturedSwap?.({
      component: PageWithArrowLayout,
      page: makePage({ component: 'PageWithArrowLayout', props: { errors: {}, title: 'Second' } }),
      preserveState: true,
    })
    flush()

    expect(container.querySelector('[data-testid="layout-title"]')?.textContent).toBe('Second')
  })

  it('useHttp clears pendingOptimistic when onBefore returns false', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    const requestSpy = vi.fn().mockResolvedValue({
      status: 200,
      data: JSON.stringify({ status: 'ok' }),
      headers: {},
    })
    vi.spyOn(http, 'getClient').mockReturnValue({ request: requestSpy } as any)

    let reqRef!: ReturnType<typeof useHttp<{ status: string }, { status: string }>>

    const TestComponent = () => {
      reqRef = useHttp<{ status: string }, { status: string }>({ status: 'idle' })
      return <span data-testid="status">{reqRef.data.status}</span>
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    await expect(
      reqRef.optimistic(() => ({ status: 'stale-optimistic' })).post('/api/save', { onBefore: () => false }),
    ).rejects.toThrow('Request cancelled by onBefore')
    flush()

    expect(reqRef.data.status).toBe('idle')

    await reqRef.get('/api/status')
    flush()

    expect(requestSpy).toHaveBeenCalledTimes(1)
    expect(reqRef.data.status).toBe('idle')
  })

  it('preserves arrow-function persistent layout across single and nested/tuple layout transitions', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let layoutMounts = 0
    let incrementLayout!: () => void

    const ArrowLayout = (props: { children?: JSX.Element; badge?: string }) => {
      layoutMounts++
      const [count, setCount] = createSignal(0)
      incrementLayout = () => setCount((c) => c + 1)
      return (
        <div data-testid="arrow-layout">
          <span data-testid="layout-count">{count()}</span>
          <span data-testid="layout-badge">{props.badge ?? 'none'}</span>
          {props.children}
        </div>
      )
    }

    const InnerLayout = (props: { children?: JSX.Element }) => (
      <section data-testid="inner-layout">{props.children}</section>
    )

    const PageA: any = () => <p data-testid="page">Page A</p>
    PageA.layout = ArrowLayout

    const PageB: any = () => <p data-testid="page">Page B</p>
    PageB.layout = [[ArrowLayout, { badge: 'tuple-b' }], InnerLayout]

    const PageC: any = () => <p data-testid="page">Page C</p>
    PageC.layout = ArrowLayout

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((opts: any) => {
      capturedSwap = opts.swapComponent
    })

    const initialPage = makePage({ component: 'PageA', url: '/a' })
    dispose = render(
      () => <App initialPage={initialPage} initialComponent={PageA} resolveComponent={() => PageA} />,
      container,
    )
    flush()

    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="page"]')?.textContent).toBe('Page A')
    expect(container.querySelector('[data-testid="layout-badge"]')?.textContent).toBe('none')

    incrementLayout()
    flush()
    expect(container.querySelector('[data-testid="layout-count"]')?.textContent).toBe('1')

    // Single arrow layout -> nested tuple [ArrowLayout, InnerLayout]
    await capturedSwap!({
      component: PageB,
      page: makePage({ component: 'PageB', url: '/b' }),
      preserveState: false,
    })

    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="layout-count"]')?.textContent).toBe('1')
    expect(container.querySelector('[data-testid="layout-badge"]')?.textContent).toBe('tuple-b')
    expect(container.querySelector('[data-testid="inner-layout"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="page"]')?.textContent).toBe('Page B')

    // Nested tuple -> single arrow layout
    await capturedSwap!({
      component: PageC,
      page: makePage({ component: 'PageC', url: '/c' }),
      preserveState: false,
    })

    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="layout-count"]')?.textContent).toBe('1')
    expect(container.querySelector('[data-testid="inner-layout"]')).toBeNull()
    expect(container.querySelector('[data-testid="page"]')?.textContent).toBe('Page C')
  })

  it('keeps pre-mount pendingInitialSwap Promise pending until onSettled commits the swapped DOM', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    const PageA = () => <div data-testid="page">Initial</div>
    const PageB = () => <div data-testid="page">Restored</div>

    let swapPromise: Promise<void> | undefined
    let resolvedEarly = false

    vi.spyOn(router, 'init').mockImplementation((opts: any) => {
      swapPromise = opts
        .swapComponent({
          component: PageB,
          page: makePage({ component: 'PageB', url: '/restored' }),
          preserveState: false,
        })
        .then(() => {
          resolvedEarly = true
        })
    })

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageA', url: '/initial' })}
          initialComponent={PageA}
          resolveComponent={() => PageA}
        />
      ),
      container,
    )

    // Before Solid flushes onSettled, the swap Promise must still be pending.
    await Promise.resolve()
    expect(resolvedEarly).toBe(false)

    flush()
    await swapPromise
    expect(resolvedEarly).toBe(true)
    expect(container.querySelector('[data-testid="page"]')?.textContent).toBe('Restored')
  })

  it('useHttp rolls back optimistic state and resets processing when JSON.stringify throws', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    const onStart = vi.fn()
    const onFinish = vi.fn()
    const onNetworkError = vi.fn()

    let reqRef!: ReturnType<typeof useHttp<{ id: any; status: string }, any>>

    const TestComponent = () => {
      reqRef = useHttp<{ id: any; status: string }, any>({
        id: 900719925474099988n,
        status: 'draft',
      })
      return <span data-testid="status">{reqRef.data.status}</span>
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    await expect(
      reqRef.optimistic(() => ({ status: 'saving' })).post('/api/orders', { onStart, onFinish, onNetworkError }),
    ).rejects.toThrow(TypeError)
    flush()

    expect(reqRef.processing).toBe(false)
    expect(reqRef.data.status).toBe('draft')
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(onNetworkError).not.toHaveBeenCalled()
  })

  it('Form preserves caller-supplied inert attribute when not processing', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    dispose = render(
      () => (
        <Form action="/profile" method="post" inert={true}>
          <input name="email" />
        </Form>
      ),
      container,
    )
    flush()

    const formEl = container.querySelector('form') as HTMLFormElement & { inert?: boolean }
    expect(formEl).not.toBeNull()
    expect(Boolean(formEl.inert || formEl.hasAttribute('inert'))).toBe(true)
  })

  it('InfiniteScroll resets loadingNext when data prop changes mid-request', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )

    const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      options?.onBefore?.()
      return undefined as any
    })

    const [activeTab, setActiveTab] = createSignal('posts')
    let scrollRef: any

    const PageWithScroll = () => (
      <InfiniteScroll
        ref={(el) => (scrollRef = el)}
        data={activeTab()}
        manual={true}
        loading={<span data-testid="loading-indicator">Loading...</span>}
      >
        {(slot) => (
          <div>
            <span data-testid="loading-flag">{String(slot.loadingNext)}</span>
            <div>Item</div>
          </div>
        )}
      </InfiniteScroll>
    )

    const initialPage = makePage({
      component: 'Feed',
      props: { errors: {}, posts: { data: [1] }, comments: { data: [2] } },
      scrollProps: {
        posts: { pageName: 'page', previousPage: null, nextPage: 2, currentPage: 1, reset: false },
        comments: { pageName: 'page', previousPage: null, nextPage: null, currentPage: 1, reset: false },
      },
    })

    dispose = render(
      () => <App initialPage={initialPage} initialComponent={PageWithScroll} resolveComponent={() => PageWithScroll} />,
      container,
    )
    flush()

    scrollRef.fetchNext()
    flush()
    expect(reloadSpy).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-testid="loading-flag"]')?.textContent).toBe('true')

    // Switch data key while the previous request is still in-flight
    setActiveTab('comments')
    flush()
    expect(container.querySelector('[data-testid="loading-flag"]')?.textContent).toBe('false')
  })

  it('useHttp does not trigger onNetworkError or roll back succeeded optimistic state when onSuccess throws', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    vi.spyOn(http, 'getClient').mockReturnValue({
      request: vi.fn().mockResolvedValue({
        status: 200,
        data: JSON.stringify({ ok: true }),
        headers: {},
      }),
    } as any)

    const onNetworkError = vi.fn()
    const onFinish = vi.fn()
    let reqRef!: ReturnType<typeof useHttp<{ liked: boolean }, { ok: boolean }>>

    const TestComponent = () => {
      reqRef = useHttp<{ liked: boolean }, { ok: boolean }>({ liked: false })
      return <span>{String(reqRef.data.liked)}</span>
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    await expect(
      reqRef
        .optimistic(() => ({ liked: true }))
        .post('/api/like', {
          onSuccess: () => {
            throw new Error('onSuccess failure')
          },
          onNetworkError,
          onFinish,
        }),
    ).rejects.toThrow('onSuccess failure')
    flush()

    expect(reqRef.wasSuccessful).toBe(true)
    expect(reqRef.data.liked).toBe(true)
    expect(reqRef.processing).toBe(false)
    expect(onNetworkError).not.toHaveBeenCalled()
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('useHttp does not trigger onNetworkError when a 2xx response contains invalid JSON', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    vi.spyOn(http, 'getClient').mockReturnValue({
      request: vi.fn().mockResolvedValue({
        status: 200,
        data: '<html>not json</html>',
        headers: {},
      }),
    } as any)

    const onNetworkError = vi.fn()
    let reqRef!: ReturnType<typeof useHttp<{ status: string }, unknown>>

    const TestComponent = () => {
      reqRef = useHttp<{ status: string }, unknown>({ status: 'idle' })
      return <span>{reqRef.data.status}</span>
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    await expect(reqRef.optimistic(() => ({ status: 'saving' })).post('/api/save', { onNetworkError })).rejects.toThrow(
      SyntaxError,
    )
    flush()

    expect(reqRef.data.status).toBe('idle')
    expect(reqRef.processing).toBe(false)
    expect(onNetworkError).not.toHaveBeenCalled()
  })

  it('Form restores live DOM transformer when props.transform throws synchronously during submit', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let shouldThrow = true
    let formRef: any

    dispose = render(
      () => (
        <Form
          ref={(el) => (formRef = el)}
          action="/users"
          method="post"
          transform={(data) => {
            if (shouldThrow) {
              throw new Error('transform boom')
            }
            return data
          }}
        >
          <input name="code" value="" />
        </Form>
      ),
      container,
    )
    flush()

    expect(() => formRef.submit()).toThrow('transform boom')

    // Update the DOM input and disable throwing; subsequent Precognition validate()
    // must invoke the restored live DOM transformer (`getTransformedData`) rather than
    // the stale submit snapshot.
    shouldThrow = false
    const input = container.querySelector('input[name="code"]') as HTMLInputElement
    input.value = 'ABC'

    const validateSpy = vi.spyOn(formRef.validator(), 'validate').mockImplementation(() => formRef.validator())
    formRef.validate('code')
    expect(validateSpy).toHaveBeenCalledWith('code', 'ABC', expect.any(Object))
  })

  it('preserves sibling prop reactivity and handles entity id changes when page props include a top-level id', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    let authRuns = 0
    function PageWithTopLevelId(props: {
      id: number
      auth: { user: string }
      record: { id: number; label: string }
      items: Array<{ id: number; text: string }>
    }) {
      const authLabel = createMemo(() => {
        authRuns += 1
        return props.auth.user
      })
      return (
        <div>
          <span data-testid="top-id">{props.id}</span>
          <span data-testid="auth-user">{authLabel()}</span>
          <span data-testid="record-label">{`${props.record.id}:${props.record.label}`}</span>
          <ul>
            <For each={props.items}>{(item) => <li data-item-id={String(item.id)}>{item.text}</li>}</For>
          </ul>
        </div>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            component: 'PageWithTopLevelId',
            props: {
              errors: {},
              id: 1,
              auth: { user: 'Alice' },
              record: { id: 10, label: 'Old' },
              items: [{ id: 100, text: 'First' }],
            },
          })}
          initialComponent={PageWithTopLevelId}
          resolveComponent={() => PageWithTopLevelId}
        />
      ),
      container,
    )
    flush()

    const firstItemEl = container.querySelector('[data-item-id="100"]')
    expect(authRuns).toBe(1)
    expect(container.querySelector('[data-testid="top-id"]')?.textContent).toBe('1')
    expect(container.querySelector('[data-testid="record-label"]')?.textContent).toBe('10:Old')

    await capturedSwap?.({
      component: PageWithTopLevelId,
      page: makePage({
        component: 'PageWithTopLevelId',
        props: {
          errors: {},
          id: 2,
          auth: { user: 'Alice' },
          record: { id: 20, label: 'New' },
          items: [
            { id: 100, text: 'First' },
            { id: 101, text: 'Second' },
          ],
        },
      }),
      preserveState: true,
    })
    flush()

    expect(container.querySelector('[data-testid="top-id"]')?.textContent).toBe('2')
    expect(container.querySelector('[data-testid="record-label"]')?.textContent).toBe('20:New')
    expect(authRuns).toBe(1)
    expect(container.querySelector('[data-item-id="100"]')).toBe(firstItemEl)
    expect(container.querySelector('[data-item-id="101"]')?.textContent).toBe('Second')
  })

  it('isolates dynamic layout prop updates across unrelated named layouts', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.spyOn(router, 'init').mockImplementation(() => {})

    let outerTitleRuns = 0
    function OuterLayout(props: { outerTitle?: string; children?: JSX.Element }) {
      const label = createMemo(() => {
        outerTitleRuns += 1
        return props.outerTitle ?? 'default-outer'
      })
      return (
        <div>
          <span data-testid="outer-title">{label()}</span>
          {props.children}
        </div>
      )
    }

    function InnerLayout(props: { innerTitle?: string; children?: JSX.Element }) {
      return (
        <div>
          <span data-testid="inner-title">{props.innerTitle ?? 'default-inner'}</span>
          {props.children}
        </div>
      )
    }

    function SamplePage() {
      return <p>Content</p>
    }
    ;(SamplePage as any).layout = {
      outer: OuterLayout,
      inner: InnerLayout,
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'SamplePage', props: { errors: {} } })}
          initialComponent={SamplePage}
          resolveComponent={() => SamplePage}
        />
      ),
      container,
    )
    flush()

    expect(outerTitleRuns).toBe(1)
    expect(container.querySelector('[data-testid="inner-title"]')?.textContent).toBe('default-inner')

    setLayoutProps('inner', { innerTitle: 'Updated Inner' })
    await Promise.resolve()
    flush()

    expect(container.querySelector('[data-testid="inner-title"]')?.textContent).toBe('Updated Inner')
    expect(outerTitleRuns).toBe(1)
    resetLayoutProps()
    await Promise.resolve()
  })

  it('does not trigger STRICT_READ_UNTRACKED when enumerating keys on page or layout props outside tracking', () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.spyOn(router, 'init').mockImplementation(() => {})

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let layoutKeys: string[] = []
    let pageKeys: string[] = []

    function KeyEnumLayout(props: Record<string, any>) {
      layoutKeys = Object.keys(props)
      return <div>{props.children}</div>
    }

    function KeyEnumPage(props: Record<string, any>) {
      pageKeys = Object.keys(props)
      return <span>{props.greeting}</span>
    }
    ;(KeyEnumPage as any).layout = [KeyEnumLayout]

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'KeyEnumPage', props: { errors: {}, greeting: 'hello' } })}
          initialComponent={KeyEnumPage}
          resolveComponent={() => KeyEnumPage}
        />
      ),
      container,
    )
    flush()

    expect(layoutKeys).toContain('greeting')
    expect(pageKeys).toContain('greeting')
    const strictReadWarnings = warnSpy.mock.calls.filter((call) =>
      call.some((arg) => typeof arg === 'string' && arg.includes('STRICT_READ_UNTRACKED')),
    )
    expect(strictReadWarnings).toHaveLength(0)
  })

  it('prevents a superseded useHttp optimistic request failure from rolling back a newer request', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let rejectFirst!: (err: Error) => void
    const firstPromise = new Promise<any>((_resolve, reject) => {
      rejectFirst = reject
    })
    let callIndex = 0
    vi.spyOn(http, 'getClient').mockReturnValue({
      request: vi.fn().mockImplementation(() => {
        callIndex += 1
        if (callIndex === 1) {
          return firstPromise
        }
        return Promise.resolve({
          status: 200,
          data: JSON.stringify({ count: 2 }),
          headers: {},
        })
      }),
    } as any)

    let reqRef!: ReturnType<typeof useHttp<{ count: number }, { count: number }>>
    const TestComponent = () => {
      reqRef = useHttp<{ count: number }, { count: number }>({ count: 0 })
      return <span data-testid="count">{reqRef.data.count}</span>
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    const firstReq = reqRef.optimistic(() => ({ count: 1 })).post('/api/count')
    flush()
    expect(reqRef.data.count).toBe(1)

    const secondReq = reqRef.optimistic(() => ({ count: 2 })).post('/api/count')
    flush()
    expect(reqRef.data.count).toBe(2)

    rejectFirst(new Error('network failure'))
    await expect(firstReq).rejects.toThrow('network failure')
    await secondReq
    flush()

    expect(reqRef.data.count).toBe(2)
  })

  it('replaces plain-object page props with Date, File, Map, Set, and newly id-keyed objects without dropping updates', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedPage!: ReturnType<typeof usePage>
    const PageComp = () => {
      capturedPage = usePage()
      return <span data-testid="entity-name">{(capturedPage.props.entity as { name: string }).name}</span>
    }

    let swapFn!: (args: any) => Promise<void>
    vi.spyOn(router, 'init').mockImplementation((opts: any) => {
      swapFn = opts.swapComponent
    })

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            props: {
              errors: {},
              value: { placeholder: true },
              entity: { name: 'Draft' },
            },
          })}
          initialComponent={PageComp}
          resolveComponent={() => PageComp}
        />
      ),
      container,
    )
    flush()

    const nextDate = new Date('2026-06-01T00:00:00.000Z')
    await swapFn({
      component: PageComp,
      page: makePage({
        props: {
          errors: {},
          value: nextDate,
          entity: { id: 1, name: 'Saved' },
        },
      }),
      preserveState: true,
    })
    flush()

    expect(capturedPage.props.value).toBeInstanceOf(Date)
    expect((capturedPage.props.value as Date).toISOString()).toBe('2026-06-01T00:00:00.000Z')
    expect((capturedPage.props.entity as { id: number; name: string }).id).toBe(1)
    expect(container.querySelector('[data-testid="entity-name"]')?.textContent).toBe('Saved')

    // Plain object -> File
    await swapFn({
      component: PageComp,
      page: makePage({
        props: {
          errors: {},
          value: { placeholder: true },
          entity: { id: 1, name: 'Saved' },
        },
      }),
      preserveState: true,
    })
    flush()

    const file = new File(['hello'], 'note.txt', { type: 'text/plain', lastModified: 1700000000000 })
    await swapFn({
      component: PageComp,
      page: makePage({
        props: {
          errors: {},
          value: file,
          entity: { id: 1, name: 'Saved' },
        },
      }),
      preserveState: true,
    })
    flush()

    expect(capturedPage.props.value).toBeInstanceOf(File)
    expect((capturedPage.props.value as File).lastModified).toBe(1700000000000)
  })

  it('keeps useHttp processing true and ignores stale progress until all overlapping requests settle', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let resolveFirst!: (val: any) => void
    let resolveSecond!: (val: any) => void
    let firstOnProgress!: (event: any) => void
    let secondOnProgress!: (event: any) => void
    let callIndex = 0

    vi.spyOn(http, 'getClient').mockReturnValue({
      request: vi.fn().mockImplementation((config: any) => {
        callIndex += 1
        if (callIndex === 1) {
          firstOnProgress = config.onUploadProgress
          return new Promise((resolve) => {
            resolveFirst = resolve
          })
        }
        secondOnProgress = config.onUploadProgress
        return new Promise((resolve) => {
          resolveSecond = resolve
        })
      }),
    } as any)

    let reqRef!: ReturnType<typeof useHttp<{ q: string }, { ok: boolean }>>
    const TestComponent = () => {
      reqRef = useHttp<{ q: string }, { ok: boolean }>({ q: 'a' })
      return <span data-testid="processing">{String(reqRef.processing)}</span>
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    const req1 = reqRef.post('/api/search')
    flush()
    expect(reqRef.processing).toBe(true)

    const req2 = reqRef.post('/api/search')
    flush()

    // Stale upload progress from req1 must not overwrite req2's progress
    secondOnProgress({ loaded: 50, total: 100, percentage: 50 })
    flush()
    expect(reqRef.progress?.percentage).toBe(50)

    firstOnProgress({ loaded: 10, total: 100, percentage: 10 })
    flush()
    expect(reqRef.progress?.percentage).toBe(50)

    // req1 finishing early must not clear processing while req2 is still in flight
    resolveFirst({ status: 200, data: JSON.stringify({ ok: true }), headers: {} })
    await req1
    flush()
    expect(reqRef.processing).toBe(true)
    expect(container.querySelector('[data-testid="processing"]')?.textContent).toBe('true')

    resolveSecond({ status: 200, data: JSON.stringify({ ok: true }), headers: {} })
    await req2
    flush()
    expect(reqRef.processing).toBe(false)
    expect(reqRef.progress).toBeNull()
  })

  it('keeps useForm processing true across overlapping async visits and handles sync cancel before onStart', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    const visits: Array<{ options: any; token: { cancel: ReturnType<typeof vi.fn> } }> = []
    vi.spyOn(router, 'post').mockImplementation((_url: any, _data: any, options: any) => {
      const token = { cancel: vi.fn() }
      visits.push({ options, token })
      options.onCancelToken?.(token)
      options.onBefore?.({})
      if (visits.length === 3) {
        // Simulate real @inertiajs/core sync cancel inside onCancelToken: onFinish fires BEFORE onStart
        options.onFinish?.({ cancelled: true })
        options.onStart?.({ cancelled: true })
        return
      }
      options.onStart?.({})
    })

    let formRef!: ReturnType<typeof useForm<{ name: string }>>
    const TestComponent = () => {
      formRef = useForm({ name: 'Alice' })
      return <span data-testid="processing">{String(formRef.processing)}</span>
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    formRef.post('/a', { async: true })
    formRef.post('/b', { async: true })
    flush()
    expect(formRef.processing).toBe(true)

    // Visit 3 finishes without ever starting; must not underflow inFlightCount
    formRef.post('/c', { async: true })
    flush()
    expect(formRef.processing).toBe(true)

    // Visit 1 finishes while Visit 2 is still active
    visits[0].options.onFinish?.({})
    flush()
    expect(formRef.processing).toBe(true)

    // Visit 2 finishes -> now processing becomes false
    visits[1].options.onFinish?.({})
    flush()
    expect(formRef.processing).toBe(false)
  })

  it('does not alias defaults and data after reset() on function-form useForm', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let formRef!: ReturnType<typeof useForm<{ profile: { name: string } }>>
    const TestComponent = () => {
      formRef = useForm(() => ({ profile: { name: 'Alice' } }))
      return <span>{formRef.data.profile.name}</span>
    }

    dispose = render(() => <TestComponent />, container)
    flush()

    formRef.reset()
    flush()
    expect(formRef.isDirty).toBe(false)

    formRef.setData((prev) => {
      prev.profile.name = 'Bob'
      return prev
    })
    flush()

    expect(formRef.data.profile.name).toBe('Bob')
    expect(formRef.isDirty).toBe(true)

    formRef.reset('profile')
    flush()
    expect(formRef.data.profile.name).toBe('Alice')
    expect(formRef.isDirty).toBe(false)

    // Partial reset must also keep defaults isolated from data
    formRef.setData((prev) => {
      prev.profile.name = 'Charlie'
      return prev
    })
    flush()
    expect(formRef.isDirty).toBe(true)
  })

  it('resets WhenVisible fetching state when params.onBefore throws synchronously', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let intersectionCb!: (entries: Array<{ isIntersecting: boolean }>) => void
    class MockIntersectionObserver {
      constructor(cb: any) {
        intersectionCb = cb
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)

    let shouldThrow = true
    const reloadSpy = vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      options.onBefore?.({})
      options.onStart?.({})
      options.onFinish?.({})
    })

    const PageComp = () => (
      <WhenVisible
        data="comments"
        params={{
          onBefore: () => {
            if (shouldThrow) {
              throw new Error('auth expired')
            }
            return true
          },
        }}
        fallback={<span data-testid="fb">Loading...</span>}
      >
        {(slot) => <span data-testid="fetching">{String(slot.fetching)}</span>}
      </WhenVisible>
    )

    dispose = render(
      () => (
        <App
          initialPage={makePage({ props: { errors: {} } })}
          initialComponent={PageComp}
          resolveComponent={() => PageComp}
        />
      ),
      container,
    )
    flush()

    expect(() => intersectionCb([{ isIntersecting: true }])).toThrow('auth expired')
    flush()

    // A subsequent intersection must not remain wedged and must retry router.reload
    shouldThrow = false
    intersectionCb([{ isIntersecting: true }])
    flush()

    expect(reloadSpy).toHaveBeenCalledTimes(2)
    expect(container.querySelector('[data-testid="fetching"]')?.textContent).toBe('false')
  })

  it('does not wedge Link data-loading, Deferred reloading, or WhenVisible fetching on sync onCancelToken cancel', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    // 1. Link: onFinish fires before onStart (cancelled: true)
    vi.spyOn(router, 'visit').mockImplementation((_url: any, options: any) => {
      options.onFinish?.({ cancelled: true })
      options.onStart?.({ cancelled: true })
    })

    dispose = render(
      () => (
        <Link href="/cancelled" data-testid="cancel-link">
          Go
        </Link>
      ),
      container,
    )
    flush()

    const linkEl = container.querySelector('[data-testid="cancel-link"]') as HTMLAnchorElement
    linkEl.click()
    flush()
    expect(linkEl.hasAttribute('data-loading')).toBe(false)

    dispose()
    container.innerHTML = ''

    // 2. Deferred: inertia:start with cancelled: true must not wedge reloading=true
    const listeners = new Map<string, Set<(e: any) => void>>()
    vi.spyOn(router, 'on').mockImplementation((type: any, cb: any) => {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)!.add(cb)
      return () => listeners.get(type)?.delete(cb)
    })

    const DeferredPage = () => (
      <Deferred data="stats" fallback={<span>Loading</span>}>
        {(slot) => <span data-testid="reloading">{String(slot.reloading)}</span>}
      </Deferred>
    )

    dispose = render(
      () => (
        <App
          initialPage={makePage({ props: { errors: {}, stats: { total: 5 } } })}
          initialComponent={DeferredPage}
          resolveComponent={() => DeferredPage}
        />
      ),
      container,
    )
    flush()

    const cancelledVisit = {
      url: new URL(window.location.href),
      preserveState: true,
      only: ['stats'],
      cancelled: true,
      interrupted: false,
    }
    listeners.get('finish')?.forEach((cb) => cb({ detail: { visit: cancelledVisit } }))
    listeners.get('start')?.forEach((cb) => cb({ detail: { visit: cancelledVisit } }))
    flush()
    expect(container.querySelector('[data-testid="reloading"]')?.textContent).toBe('false')

    dispose()
    container.innerHTML = ''

    // 3. WhenVisible: onFinish before onStart with cancelled: true must not wedge fetching=true
    let intersectionCb!: (entries: Array<{ isIntersecting: boolean }>) => void
    class MockIntersectionObserver {
      constructor(cb: any) {
        intersectionCb = cb
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)

    vi.spyOn(router, 'reload').mockImplementation((options: any) => {
      options.onFinish?.({ cancelled: true })
      options.onStart?.({ cancelled: true })
    })

    const WhenVisiblePage = () => (
      <WhenVisible data="comments" always fallback={<span>Loading</span>}>
        {(slot) => <span data-testid="wv-fetching">{String(slot.fetching)}</span>}
      </WhenVisible>
    )

    dispose = render(
      () => (
        <App
          initialPage={makePage({ props: { errors: {}, comments: ['hi'] } })}
          initialComponent={WhenVisiblePage}
          resolveComponent={() => WhenVisiblePage}
        />
      ),
      container,
    )
    flush()

    intersectionCb([{ isIntersecting: true }])
    flush()
    expect(container.querySelector('[data-testid="wv-fetching"]')?.textContent).toBe('false')
  })

  it('preserves 3-arg renderHelper props containing a function-valued `component` key', () => {
    container = document.createElement('div')
    document.body.appendChild(container)
    vi.spyOn(router, 'init').mockImplementation(() => {})

    const SidebarWidget = () => <aside data-testid="sidebar">Sidebar</aside>

    function SiteLayout(props: { component: () => JSX.Element; title: string; children?: JSX.Element }) {
      return (
        <div data-testid="site-layout">
          <span data-testid="layout-title">{props.title}</span>
          {props.component()}
          {props.children}
        </div>
      )
    }

    const PageWithComponentPropLayout: any = () => <main data-testid="page-body">Settings Body</main>
    PageWithComponentPropLayout.layout = (h: any, page: any) =>
      h(SiteLayout, { component: SidebarWidget, title: 'Settings' }, [page])

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'Settings', props: { errors: {} } })}
          initialComponent={PageWithComponentPropLayout}
          resolveComponent={() => PageWithComponentPropLayout}
        />
      ),
      container,
    )
    flush()

    expect(container.querySelector('[data-testid="layout-title"]')?.textContent).toBe('Settings')
    expect(container.querySelector('[data-testid="sidebar"]')?.textContent).toBe('Sidebar')
    expect(container.querySelector('[data-testid="page-body"]')?.textContent).toBe('Settings Body')
  })

  it('cancels pending hover prefetch timer if Link prefetch changes away from hover mid-hover', () => {
    vi.useFakeTimers()
    try {
      container = document.createElement('div')
      document.body.appendChild(container)

      const prefetchSpy = vi.spyOn(router, 'prefetch').mockImplementation(() => {})
      const [mode, setMode] = createSignal<'hover' | false>('hover')

      dispose = render(
        () => (
          <Link href="/users" prefetch={mode()}>
            Users
          </Link>
        ),
        container,
      )
      flush()

      const anchor = container.querySelector('a')!
      anchor.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }))
      vi.advanceTimersByTime(20)

      setMode(false)
      flush()

      anchor.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }))
      vi.advanceTimersByTime(200)

      expect(prefetchSpy).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('Form observes hidden input attribute mutations and synthetic checkbox clicks via observeFormChanges', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    const [token, setToken] = createSignal('abc')
    let checkboxEl: HTMLInputElement | undefined

    dispose = render(
      () => (
        <Form action="/submit" method="post">
          {(form) => (
            <>
              <span data-testid="dirty">{form.isDirty ? 'dirty' : 'clean'}</span>
              <input type="hidden" name="token" value={token()} />
              <input ref={(el) => (checkboxEl = el)} type="checkbox" name="flag" />
            </>
          )}
        </Form>
      ),
      container,
    )
    flush()

    expect(container.querySelector('[data-testid="dirty"]')?.textContent).toBe('clean')

    setToken('xyz')
    flush()
    await new Promise((r) => setTimeout(r, 20))
    expect(container.querySelector('[data-testid="dirty"]')?.textContent).toBe('dirty')

    setToken('abc')
    flush()
    await new Promise((r) => setTimeout(r, 20))
    expect(container.querySelector('[data-testid="dirty"]')?.textContent).toBe('clean')

    const setChecked = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')!.set!
    setChecked.call(checkboxEl!, true)
    checkboxEl!.dispatchEvent(new Event('click', { bubbles: true }))
    await new Promise((r) => setTimeout(r, 20))
    expect(container.querySelector('[data-testid="dirty"]')?.textContent).toBe('dirty')
  })

  it('InfiniteScroll exposes failed/failedPrevious/failedNext and resets them on retry', async () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    try {
      container = document.createElement('div')
      document.body.appendChild(container)

      const page = makePage({
        component: 'Users',
        props: { errors: {}, users: { data: [{ id: 1, name: 'Alice' }] } },
        scrollProps: {
          users: {
            pageName: 'page',
            previousPage: 1,
            nextPage: 3,
            currentPage: 2,
            reset: false,
          },
        },
      })

      let failNext = true
      vi.spyOn(router, 'reload').mockImplementation((options?: any) => {
        options?.onBefore?.({} as any)
        if (failNext) {
          options?.onNetworkError?.(new Error('offline'))
          options?.onFinish?.({} as any)
        } else {
          options?.onSuccess?.(page)
          options?.onFinish?.({} as any)
        }
        return undefined as any
      })

      let slotApi: any
      let prevApi: any
      let nextApi: any

      const UsersPage: any = () => (
        <InfiniteScroll
          data="users"
          manual
          previous={(slot) => {
            prevApi = slot
            return <span data-testid="prev-failed">{String(slot.failed)}</span>
          }}
          next={(slot) => {
            nextApi = slot
            return <span data-testid="next-failed">{String(slot.failed)}</span>
          }}
        >
          {(slot) => {
            slotApi = slot
            return (
              <div>
                <span data-testid="slot-failed">{String(slot.failed)}</span>
                <span data-testid="slot-failed-prev">{String(slot.failedPrevious)}</span>
                <span data-testid="slot-failed-next">{String(slot.failedNext)}</span>
              </div>
            )
          }}
        </InfiniteScroll>
      )

      dispose = render(
        () => <App initialPage={page} initialComponent={UsersPage} resolveComponent={() => UsersPage} />,
        container,
      )
      flush()

      expect(container.querySelector('[data-testid="prev-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="next-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed"]')?.textContent).toBe('false')

      nextApi.fetch()
      flush()
      expect(container.querySelector('[data-testid="next-failed"]')?.textContent).toBe('true')
      expect(container.querySelector('[data-testid="prev-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed"]')?.textContent).toBe('true')
      expect(container.querySelector('[data-testid="slot-failed-next"]')?.textContent).toBe('true')
      expect(slotApi.failedPrevious).toBe(false)

      failNext = false
      nextApi.fetch()
      flush()
      expect(container.querySelector('[data-testid="next-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed-next"]')?.textContent).toBe('false')

      failNext = true
      prevApi.fetch()
      flush()
      expect(container.querySelector('[data-testid="prev-failed"]')?.textContent).toBe('true')
      expect(container.querySelector('[data-testid="next-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed"]')?.textContent).toBe('true')
      expect(container.querySelector('[data-testid="slot-failed-prev"]')?.textContent).toBe('true')
      expect(slotApi.failedNext).toBe(false)

      failNext = false
      prevApi.fetch()
      flush()
      expect(container.querySelector('[data-testid="prev-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed-prev"]')?.textContent).toBe('false')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('keeps persistent layout effects stable across reloads when layout static props and read page props are unchanged', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let layoutEffectRuns = 0

    const StableLayout = (props: { file: { url: string }; section?: string; children: any }) => {
      createEffect(
        () => props.file.url,
        () => {
          layoutEffectRuns++
        },
      )
      return (
        <div>
          <span data-testid="layout-file">{props.file.url}</span>
          <span data-testid="layout-section">{props.section}</span>
          {props.children}
        </div>
      )
    }

    const ReloadPage: any = (props: { tick: number }) => <span data-testid="tick">{props.tick}</span>
    ReloadPage.layout = [StableLayout, { section: 'docs' }]

    const initialPage = makePage({
      component: 'ReloadPage',
      url: '/reload',
      props: { errors: {}, file: { url: '/report.pdf' }, tick: 0 },
    })

    let swapHandler: any
    vi.spyOn(router, 'init').mockImplementation((config: any) => {
      swapHandler = config.swapComponent
    })

    dispose = render(
      () => <App initialPage={initialPage} initialComponent={ReloadPage} resolveComponent={() => ReloadPage} />,
      container,
    )
    flush()
    expect(layoutEffectRuns).toBe(1)

    await swapHandler({
      component: ReloadPage,
      page: makePage({
        component: 'ReloadPage',
        url: '/reload',
        props: { errors: {}, file: { url: '/report.pdf' }, tick: 1 },
      }),
      preserveState: true,
    })
    flush()

    expect(container.querySelector('[data-testid="tick"]')?.textContent).toBe('1')
    expect(layoutEffectRuns).toBe(1)

    await swapHandler({
      component: ReloadPage,
      page: makePage({
        component: 'ReloadPage',
        url: '/reload',
        props: { errors: {}, file: { url: '/other.pdf' }, tick: 2 },
      }),
      preserveState: true,
    })
    flush()

    expect(container.querySelector('[data-testid="layout-file"]')?.textContent).toBe('/other.pdf')
    expect(layoutEffectRuns).toBe(2)
  })

  it('passes renderPage to App children callback with resolved layouts and dynamic layout props', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    const ShellLayout = (props: { title?: string; children: any }) => (
      <section data-testid="shell-layout">
        <h2 data-testid="shell-title">{props.title ?? 'Default'}</h2>
        {props.children}
      </section>
    )

    const DemoPage: any = () => (
      <div>
        <span data-testid="demo-body">Hello</span>
        <button data-testid="update-btn" onClick={() => setLayoutProps({ title: 'Updated' })}>
          Update
        </button>
      </div>
    )
    DemoPage.layout = [ShellLayout, { title: 'Initial' }]

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'Demo', props: { errors: {} } })}
          initialComponent={DemoPage}
          resolveComponent={() => DemoPage}
        >
          {({ renderPage }) => <div data-testid="custom-wrapper">{renderPage()}</div>}
        </App>
      ),
      container,
    )
    flush()

    expect(container.querySelector('[data-testid="custom-wrapper"] [data-testid="shell-title"]')?.textContent).toBe(
      'Initial',
    )
    expect(container.querySelector('[data-testid="custom-wrapper"] [data-testid="demo-body"]')?.textContent).toBe(
      'Hello',
    )

    try {
      ;(container.querySelector('[data-testid="update-btn"]') as HTMLButtonElement).click()
      await Promise.resolve()
      flush()

      expect(container.querySelector('[data-testid="custom-wrapper"] [data-testid="shell-title"]')?.textContent).toBe(
        'Updated',
      )
    } finally {
      resetLayoutProps()
      await Promise.resolve()
    }
  })

  it('preserves custom App children wrapper and shared persistent layout across navigations when using renderPage', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    let layoutMounts = 0
    const SharedLayout = (props: { children: any }) => {
      layoutMounts++
      return <section data-testid="shared-layout">{props.children}</section>
    }

    const PageA: any = () => <span data-testid="page-body">Page A</span>
    PageA.layout = SharedLayout

    const PageB: any = () => <span data-testid="page-body">Page B</span>
    PageB.layout = SharedLayout

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageA', props: { errors: {} } })}
          initialComponent={PageA}
          resolveComponent={(name) => (name === 'PageA' ? PageA : PageB)}
        >
          {({ renderPage }) => <div data-testid="persistent-wrapper">{renderPage()}</div>}
        </App>
      ),
      container,
    )
    flush()

    const wrapperBefore = container.querySelector('[data-testid="persistent-wrapper"]')
    expect(wrapperBefore).not.toBeNull()
    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="page-body"]')?.textContent).toBe('Page A')

    await capturedSwap?.({
      component: PageB,
      page: makePage({ component: 'PageB', props: { errors: {} } }),
      preserveState: false,
    })
    flush()

    const wrapperAfter = container.querySelector('[data-testid="persistent-wrapper"]')
    expect(wrapperAfter).toBe(wrapperBefore)
    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="page-body"]')?.textContent).toBe('Page B')
  })

  it('still swaps pages for legacy App children callbacks that destructure Component, props, and key', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    const PageA: any = (props: { label: string }) => <span data-testid="legacy-page">A:{props.label}</span>
    const PageB: any = (props: { label: string }) => <span data-testid="legacy-page">B:{props.label}</span>

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageA', props: { errors: {}, label: 'one' } })}
          initialComponent={PageA}
          resolveComponent={(name) => (name === 'PageA' ? PageA : PageB)}
        >
          {({ Component, props, key }) => (
            <div data-testid="legacy-wrapper" data-key={String(key)}>
              <Component {...props} />
            </div>
          )}
        </App>
      ),
      container,
    )
    flush()

    expect(container.querySelector('[data-testid="legacy-page"]')?.textContent).toBe('A:one')

    await capturedSwap?.({
      component: PageB,
      page: makePage({ component: 'PageB', props: { errors: {}, label: 'two' } }),
      preserveState: false,
    })
    flush()

    expect(container.querySelector('[data-testid="legacy-page"]')?.textContent).toBe('B:two')
  })

  it('does not eagerly evaluate layouts or double-mount arrow-layout pages when App children omits renderPage', () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let layoutMounts = 0
    let pageMounts = 0
    let pageEffects = 0
    let defaultLayoutCalls = 0

    const ArrowLayout = (props: { children: any }) => {
      layoutMounts++
      return <div data-testid="ghost-layout">{props.children}</div>
    }

    const PageWithArrow: any = (props: { title: string }) => {
      pageMounts++
      createEffect(
        () => props.title,
        () => {
          pageEffects++
        },
      )
      return <span data-testid="direct-page">{props.title}</span>
    }
    PageWithArrow.layout = ArrowLayout

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageWithArrow', props: { errors: {}, title: 'Direct' } })}
          initialComponent={PageWithArrow}
          resolveComponent={() => PageWithArrow}
          defaultLayout={() => {
            defaultLayoutCalls++
            return null
          }}
        >
          {({ Component, props }) => <Component {...props} />}
        </App>
      ),
      container,
    )
    flush()

    expect(layoutMounts).toBe(0)
    expect(pageMounts).toBe(1)
    expect(pageEffects).toBe(1)
    expect(defaultLayoutCalls).toBe(0)
    expect(container.querySelector('[data-testid="ghost-layout"]')).toBeNull()
    expect(container.querySelector('[data-testid="direct-page"]')?.textContent).toBe('Direct')
  })

  it('keeps arrow outer persistent layout effects stable across reloads when transitioning to tuple static props', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let layoutMounts = 0
    let layoutEffectRuns = 0

    const ArrowOuterLayout = (props: { file: { url: string }; section?: string; children: any }) => {
      layoutMounts++
      createEffect(
        () => props.file.url,
        () => {
          layoutEffectRuns++
        },
      )
      return (
        <div>
          <span data-testid="arrow-file">{props.file.url}</span>
          <span data-testid="arrow-section">{props.section ?? 'none'}</span>
          {props.children}
        </div>
      )
    }

    const PageA: any = () => <span data-testid="arrow-page">A</span>
    PageA.layout = ArrowOuterLayout

    const PageB: any = (props: { tick: number }) => <span data-testid="arrow-page">B:{props.tick}</span>
    PageB.layout = [ArrowOuterLayout, { section: 'docs' }]

    let swapHandler: any
    vi.spyOn(router, 'init').mockImplementation((config: any) => {
      swapHandler = config.swapComponent
    })

    dispose = render(
      () => (
        <App
          initialPage={makePage({
            component: 'PageA',
            url: '/a',
            props: { errors: {}, file: { url: '/report.pdf' } },
          })}
          initialComponent={PageA}
          resolveComponent={(name) => (name === 'PageA' ? PageA : PageB)}
        />
      ),
      container,
    )
    flush()
    expect(layoutMounts).toBe(1)
    expect(layoutEffectRuns).toBe(1)

    await swapHandler({
      component: PageB,
      page: makePage({
        component: 'PageB',
        url: '/b',
        props: { errors: {}, file: { url: '/report.pdf' }, tick: 0 },
      }),
      preserveState: false,
    })
    flush()
    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="arrow-section"]')?.textContent).toBe('docs')
    const runsAfterTransition = layoutEffectRuns

    await swapHandler({
      component: PageB,
      page: makePage({
        component: 'PageB',
        url: '/b',
        props: { errors: {}, file: { url: '/report.pdf' }, tick: 1 },
      }),
      preserveState: true,
    })
    flush()

    expect(layoutMounts).toBe(1)
    expect(container.querySelector('[data-testid="arrow-page"]')?.textContent).toBe('B:1')
    expect(layoutEffectRuns).toBe(runsAfterTransition)
  })

  it('cleanly unmounts and remounts renderPage() inside conditional <Show> across navigations and dynamic layout props', async () => {
    container = document.createElement('div')
    document.body.appendChild(container)

    let capturedSwap: ((args: any) => Promise<void>) | undefined
    vi.spyOn(router, 'init').mockImplementation((options: any) => {
      capturedSwap = options.swapComponent
    })

    const [visible, setVisible] = createSignal(true)
    let layoutMounts = 0
    let layoutCleanups = 0
    let pageAMounts = 0

    const ArrowLayout = (props: { badge?: string; children: any }) => {
      layoutMounts++
      createEffect(
        () => true,
        () => () => {
          layoutCleanups++
        },
      )
      return (
        <section data-testid="cond-layout" data-badge={props.badge ?? 'none'}>
          {props.children}
        </section>
      )
    }

    const PageA: any = () => {
      pageAMounts++
      return <span data-testid="cond-page">Page A</span>
    }
    PageA.layout = ArrowLayout

    const PageB: any = () => <span data-testid="cond-page">Page B</span>
    PageB.layout = [ArrowLayout, { badge: 'pro' }]

    dispose = render(
      () => (
        <App
          initialPage={makePage({ component: 'PageA', props: { errors: {} } })}
          initialComponent={PageA}
          resolveComponent={(name) => (name === 'PageA' ? PageA : PageB)}
        >
          {({ renderPage }) => (
            <div data-testid="cond-wrapper">
              <Show when={visible()}>{renderPage()}</Show>
            </div>
          )}
        </App>
      ),
      container,
    )
    flush()

    expect(layoutMounts).toBe(1)
    expect(layoutCleanups).toBe(0)
    expect(pageAMounts).toBe(1)
    expect(container.querySelector('[data-testid="cond-page"]')?.textContent).toBe('Page A')

    // Unmount renderPage() via <Show>
    setVisible(false)
    flush()
    expect(layoutCleanups).toBe(1)
    expect(container.querySelector('[data-testid="cond-layout"]')).toBeNull()
    expect(container.querySelector('[data-testid="cond-page"]')).toBeNull()

    // Remount renderPage() via <Show>
    setVisible(true)
    flush()
    expect(layoutMounts).toBe(2)
    expect(pageAMounts).toBe(2)
    expect(container.querySelector('[data-testid="cond-page"]')?.textContent).toBe('Page A')

    // Transition arrow outer layout to tuple static props while mounted inside <Show>
    await capturedSwap?.({
      component: PageB,
      page: makePage({ component: 'PageB', props: { errors: {} } }),
      preserveState: false,
    })
    flush()
    expect(layoutMounts).toBe(2)
    expect(container.querySelector('[data-testid="cond-layout"]')?.getAttribute('data-badge')).toBe('pro')
    expect(container.querySelector('[data-testid="cond-page"]')?.textContent).toBe('Page B')

    try {
      setLayoutProps({ badge: 'enterprise' })
      await Promise.resolve()
      flush()
      expect(container.querySelector('[data-testid="cond-layout"]')?.getAttribute('data-badge')).toBe('enterprise')
    } finally {
      resetLayoutProps()
      await Promise.resolve()
    }
  })

  it('InfiniteScroll clears failedNext immediately on in-flight retry and resets failed flags on scrollProps data reset', async () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    try {
      container = document.createElement('div')
      document.body.appendChild(container)

      const page = makePage({
        component: 'Users',
        props: { errors: {}, users: { data: [{ id: 1, name: 'Alice' }] } },
        scrollProps: {
          users: {
            pageName: 'page',
            previousPage: 1,
            nextPage: 3,
            currentPage: 2,
            reset: false,
          },
        },
      })

      let deferReload = false
      let completeDeferredReload: ((failed: boolean) => void) | undefined

      vi.spyOn(router, 'reload').mockImplementation((options?: any) => {
        options?.onBefore?.({} as any)
        if (deferReload) {
          completeDeferredReload = (failed: boolean) => {
            if (failed) {
              options?.onNetworkError?.(new Error('offline'))
            } else {
              options?.onSuccess?.(page)
            }
            options?.onFinish?.({} as any)
          }
        } else {
          options?.onNetworkError?.(new Error('offline'))
          options?.onFinish?.({} as any)
        }
        return undefined as any
      })

      let nextApi: any
      let slotApi: any

      const UsersPage: any = () => (
        <InfiniteScroll
          data="users"
          manual
          next={(slot) => {
            nextApi = slot
            return (
              <div>
                <span data-testid="next-loading">{String(slot.loading)}</span>
                <span data-testid="next-failed">{String(slot.failed)}</span>
              </div>
            )
          }}
        >
          {(slot) => {
            slotApi = slot
            return (
              <div>
                <span data-testid="slot-failed">{String(slot.failed)}</span>
                <span data-testid="slot-failed-next">{String(slot.failedNext)}</span>
              </div>
            )
          }}
        </InfiniteScroll>
      )

      dispose = render(
        () => <App initialPage={page} initialComponent={UsersPage} resolveComponent={() => UsersPage} />,
        container,
      )
      flush()

      // First attempt fails -> failedNext becomes true
      nextApi.fetch()
      flush()
      expect(container.querySelector('[data-testid="next-failed"]')?.textContent).toBe('true')
      expect(container.querySelector('[data-testid="slot-failed-next"]')?.textContent).toBe('true')

      // Second attempt stays in-flight (onBefore fired, onFinish not yet fired) -> failedNext must clear immediately
      deferReload = true
      nextApi.fetch()
      flush()
      expect(container.querySelector('[data-testid="next-loading"]')?.textContent).toBe('true')
      expect(container.querySelector('[data-testid="next-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed-next"]')?.textContent).toBe('false')

      // Fail the in-flight request so failedNext returns to true
      completeDeferredReload?.(true)
      flush()
      expect(container.querySelector('[data-testid="next-loading"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="next-failed"]')?.textContent).toBe('true')
      expect(slotApi.failedNext).toBe(true)

      // Simulate Inertia data reset (scrollProps.users.reset = true on success event)
      page.scrollProps!.users.reset = true
      document.dispatchEvent(new CustomEvent('inertia:success', { detail: { page } }))
      flush()

      expect(container.querySelector('[data-testid="next-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed"]')?.textContent).toBe('false')
      expect(container.querySelector('[data-testid="slot-failed-next"]')?.textContent).toBe('false')
      expect(slotApi.failedNext).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
