import { http, router } from '@inertiajs/core'
import { render } from '@solidjs/web'
import { createEffect, createMemo, createRoot, createSignal, flush, onSettled, snapshot } from 'solid-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Form, useForm, useFormContext, useHttp } from '../src'

describe('useForm, useHttp, and <Form> component', () => {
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
    vi.restoreAllMocks()
  })

  it('useForm tracks reactive data, isDirty, errors, reset, setDefaults, dontRemember, and submits via router', () => {
    const postSpy = vi.spyOn(router, 'post').mockImplementation((_url, _data, options) => {
      options?.onStart?.({} as any)
      options?.onSuccess?.({} as any)
      options?.onFinish?.({} as any)
    })
    const rememberSpy = vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockReturnValue(undefined)

    const form = createRoot((cleanup) => {
      dispose = cleanup
      return useForm('user-form', { name: 'Alice', email: '', password: 'secret' }).dontRemember('password')
    })

    expect(form.data.name).toBe('Alice')
    expect(form.isDirty).toBe(false)
    expect(form.hasErrors).toBe(false)

    form.setData('name', 'Bob')
    flush()
    expect(form.data.name).toBe('Bob')
    expect(form.isDirty).toBe(true)
    expect(rememberSpy).toHaveBeenCalledWith({ name: 'Bob', email: '' }, 'user-form:data')

    form.setError('email', 'Email is required')
    flush()
    expect(form.hasErrors).toBe(true)
    expect(form.errors.email).toBe('Email is required')

    form.clearErrors('email')
    flush()
    expect(form.hasErrors).toBe(false)

    form.transform((d) => ({ ...d, trimmed: true }))
    form.post('/users')
    flush()

    expect(postSpy).toHaveBeenCalledTimes(1)
    expect(postSpy.mock.calls[0][0]).toBe('/users')
    expect(postSpy.mock.calls[0][1]).toEqual({ name: 'Bob', email: '', password: 'secret', trimmed: true })
    expect(form.wasSuccessful).toBe(true)
    expect(form.recentlySuccessful).toBe(true)
    expect(form.processing).toBe(false)

    form.setData('name', 'Charlie')
    flush()
    expect(form.isDirty).toBe(true)
    form.reset('name')
    flush()
    expect(form.data.name).toBe('Bob')
    expect(form.isDirty).toBe(false)
  })

  it('useHttp sends JSON request, updates reactive response, handles 422 errors, and rolls back optimistic state', async () => {
    const mockRequest = vi.fn()
    vi.spyOn(http, 'getClient').mockReturnValue({ request: mockRequest } as any)

    const req = createRoot((cleanup) => {
      dispose = cleanup
      return useHttp<{ query: string }, { items: string[] }>({ query: 'solid' })
    })

    mockRequest.mockResolvedValueOnce({
      status: 200,
      data: JSON.stringify({ items: ['a', 'b'] }),
      headers: {},
    })

    const res = await req.post('/api/search')
    expect(res).toEqual({ items: ['a', 'b'] })
    expect(req.response).toEqual({ items: ['a', 'b'] })
    expect(req.wasSuccessful).toBe(true)
    expect(req.processing).toBe(false)

    mockRequest.mockResolvedValueOnce({
      status: 422,
      data: JSON.stringify({ errors: { query: ['Too short'] } }),
      headers: {},
    })

    await req.post('/api/search')
    expect(req.hasErrors).toBe(true)
    expect(req.errors.query).toBe('Too short')

    // Optimistic update and rollback on failure
    mockRequest.mockRejectedValueOnce(new Error('Network down'))

    await expect(req.optimistic(() => ({ query: 'optimistic-value' })).post('/api/fail')).rejects.toThrow()

    flush()
    expect(req.data.query).toBe('solid')
  })

  it('<Form> submits form data, exposes ref before parent onSettled, and supports disableWhileProcessing & cancelOnUnmount', async () => {
    let activeCancelSpy = vi.fn()
    let finishCallbacks: Array<() => void> = []

    const postSpy = vi.spyOn(router, 'post').mockImplementation((_url, _data, options) => {
      options?.onCancelToken?.({ cancel: activeCancelSpy } as any)
      options?.onStart?.({} as any)
      finishCallbacks.push(() => {
        options?.onSuccess?.({} as any)
        options?.onFinish?.({} as any)
      })
    })

    let contextRef: any
    let parentFormRef: any
    let refWasReadyInParentOnSettled = false

    function ChildReader() {
      contextRef = useFormContext()
      return <span data-testid="ctx">{contextRef ? 'connected' : 'none'}</span>
    }

    function Wrapper() {
      onSettled(() => {
        refWasReadyInParentOnSettled = Boolean(parentFormRef && typeof parentFormRef.submit === 'function')
      })

      return (
        <Form
          action="/submit"
          method="post"
          disableWhileProcessing
          cancelOnUnmount
          withAllErrors
          ref={(api) => {
            parentFormRef = api
          }}
        >
          {(form) => (
            <>
              <input name="title" value="Hello Solid" />
              <ChildReader />
              <span data-testid="success">{form.wasSuccessful ? 'yes' : 'no'}</span>
              <button type="submit">Go</button>
            </>
          )}
        </Form>
      )
    }

    dispose = render(() => <Wrapper />, container)

    flush()
    await Promise.resolve()
    flush()

    expect(refWasReadyInParentOnSettled).toBe(true)
    expect(container.querySelector('[data-testid="ctx"]')?.textContent).toBe('connected')
    expect(contextRef).toBeDefined()

    const formEl = container.querySelector('form')!
    formEl.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    flush()

    expect(postSpy).toHaveBeenCalledTimes(1)
    expect(postSpy.mock.calls[0][0]).toBe('/submit')
    expect(postSpy.mock.calls[0][1]).toEqual({ title: 'Hello Solid' })
    expect((formEl as any).inert === true || formEl.hasAttribute('inert')).toBe(true)

    // Unmount while processing should trigger cancelOnUnmount
    dispose()
    dispose = undefined
    expect(activeCancelSpy).toHaveBeenCalledTimes(1)
  })

  it('<Form> mounts non-function JSX children exactly once without double evaluation', () => {
    let childMounts = 0
    function StaticChild() {
      childMounts++
      return <input name="email" value="a@b.com" />
    }

    dispose = render(
      () => (
        <Form action="/jsx-child" method="post">
          <StaticChild />
        </Form>
      ),
      container,
    )

    flush()
    expect(childMounts).toBe(1)
    expect(container.querySelector('input[name="email"]')).not.toBeNull()
  })

  it('useForm reset() sees defaults updated by setDefaults() in the same tick', () => {
    const form = createRoot((cleanup) => {
      dispose = cleanup
      return useForm({ name: 'Alice', role: 'user' })
    })

    form.setData('name', 'Charlie')
    form.setDefaults('name', 'Bob')
    form.reset()
    flush()

    expect(form.data.name).toBe('Bob')
    expect(form.isDirty).toBe(false)
  })

  it('function-form useForm(() => ...) invokes factory once on mount without STRICT_READ_UNTRACKED', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const [initialName] = createSignal('Ada')
    let factoryCalls = 0

    function EditPage() {
      const form = useForm(() => {
        factoryCalls++
        return { name: initialName() }
      })
      return <span data-testid="form-name">{form.data.name}</span>
    }

    dispose = render(() => <EditPage />, container)
    flush()

    expect(factoryCalls).toBe(1)
    expect(container.querySelector('[data-testid="form-name"]')?.textContent).toBe('Ada')
    const allLogs = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((a) => a.join(' '))
    expect(allLogs.filter((m) => m.includes('STRICT_READ_UNTRACKED'))).toEqual([])
  })

  it('Form exposed submit works safely when wired directly to onClick={form.submit}', () => {
    const visitSpy = vi.spyOn(router, 'visit').mockImplementation(() => {})

    dispose = render(
      () => (
        <Form action="/users" method="post">
          {(form) => (
            <>
              <input name="name" value="Ada" />
              <button type="button" data-testid="custom-submit" onClick={form.submit}>
                Save
              </button>
            </>
          )}
        </Form>
      ),
      container,
    )

    flush()
    const btn = container.querySelector('[data-testid="custom-submit"]') as HTMLButtonElement
    expect(() => btn.click()).not.toThrow()
    expect(visitSpy).toHaveBeenCalledTimes(1)
  })

  it('useForm withPrecognition preserves normalized errors on setError and clearErrors', () => {
    const simpleForm = createRoot((cleanup) => {
      dispose = cleanup
      return useForm('post', '/users', { email: '', name: '' })
    })

    simpleForm.setError('email', ['First error', 'Second error'] as unknown as string)
    simpleForm.setError('name', 'Required')
    flush()
    expect(simpleForm.errors).toEqual({ email: 'First error', name: 'Required' })

    simpleForm.clearErrors('email')
    flush()
    expect(simpleForm.errors).toEqual({ name: 'Required' })

    dispose?.()

    const allErrorsForm = createRoot((cleanup) => {
      dispose = cleanup
      return useForm('post', '/users', { name: '' }).withAllErrors()
    })

    allErrorsForm.setError('name', 'Required')
    flush()
    expect(allErrorsForm.errors).toEqual({ name: ['Required'] })
  })

  it('useHttp classifies non-JSON non-2xx responses as HttpResponseError instead of SyntaxError', async () => {
    vi.spyOn(http, 'getClient').mockReturnValue({
      request: vi.fn().mockResolvedValue({
        status: 302,
        data: '<html>Redirecting...</html>',
        headers: {},
      }),
    } as any)

    const onHttpException = vi.fn()
    const onNetworkError = vi.fn()

    const req = createRoot((cleanup) => {
      dispose = cleanup
      return useHttp({ q: 'solid' })
    })

    await expect(req.get('/api/redirect', { onHttpException, onNetworkError })).rejects.toThrow(
      'Request failed with status 302',
    )

    expect(onHttpException).toHaveBeenCalledTimes(1)
    expect(onNetworkError).not.toHaveBeenCalled()
  })

  it('Form supports Solid array refs and variable refs', () => {
    const cb1 = vi.fn()
    const cb2 = vi.fn()
    // oxlint-disable-next-line no-unassigned-vars
    let varRef!: any

    dispose = render(
      () => (
        <>
          <Form action="/arr" method="post" ref={[cb1, cb2]}>
            <input name="a" value="1" />
          </Form>
          <Form action="/var" method="post" ref={varRef}>
            <input name="b" value="2" />
          </Form>
        </>
      ),
      container,
    )

    flush()
    expect(cb1).toHaveBeenCalledTimes(1)
    expect(cb2).toHaveBeenCalledTimes(1)
    expect(typeof cb1.mock.calls[0][0].submit).toBe('function')
    expect(typeof varRef?.submit).toBe('function')
  })

  it('useHttp handles HTTP 422 with empty or non-JSON body without throwing SyntaxError', async () => {
    vi.spyOn(http, 'getClient').mockReturnValue({
      request: vi.fn().mockResolvedValue({
        status: 422,
        data: '',
        headers: {},
      }),
    } as any)

    const onError = vi.fn()
    const req1 = createRoot((cleanup) => {
      dispose = cleanup
      return useHttp({ name: '' })
    })
    await req1.post('/empty-422', { onError })
    flush()
    expect(onError).toHaveBeenCalledWith({})
    dispose?.()

    vi.spyOn(http, 'getClient').mockReturnValue({
      request: vi.fn().mockResolvedValue({
        status: 422,
        data: '<html>Proxy Error</html>',
        headers: {},
      }),
    } as any)

    const onHttpException = vi.fn()
    const req2 = createRoot((cleanup) => {
      dispose = cleanup
      return useHttp({ name: '' })
    })
    await expect(req2.post('/html-422', { onHttpException })).rejects.toThrow('Request failed with status 422')
    expect(onHttpException).toHaveBeenCalledTimes(1)
  })

  it('setData(key, value) preserves fine-grained reactivity, structural sharing, and useRemember persistence', () => {
    const postSpy = vi.spyOn(router, 'post').mockImplementation(() => {})
    const rememberSpy = vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockReturnValue(undefined)

    let emailRuns = 0
    let roleRuns = 0
    let nameRuns = 0
    let tagRuns = 0

    const form = createRoot((cleanup) => {
      dispose = cleanup
      const f = useForm('profile-form', {
        email: 'a@example.com',
        user: { name: 'Alice', role: 'admin' },
        items: [{ title: 'first' }],
      })

      const emailMemo = createMemo(() => {
        emailRuns += 1
        return f.data.email
      })
      const nameMemo = createMemo(() => {
        nameRuns += 1
        return f.data.user.name
      })
      const roleMemo = createMemo(() => {
        roleRuns += 1
        return f.data.user.role
      })
      const tagMemo = createMemo(() => {
        tagRuns += 1
        return f.data.items[0]?.title
      })

      createEffect(
        () => [emailMemo(), nameMemo(), roleMemo(), tagMemo()],
        () => {},
      )

      return f
    })

    flush()
    expect({ emailRuns, nameRuns, roleRuns, tagRuns }).toEqual({
      emailRuns: 1,
      nameRuns: 1,
      roleRuns: 1,
      tagRuns: 1,
    })

    // Top-level primitive update only notifies `email` and triggers `useRemember`
    form.setData('email', 'b@example.com')
    flush()
    expect(form.data.email).toBe('b@example.com')
    expect(form.isDirty).toBe(true)
    expect({ emailRuns, nameRuns, roleRuns, tagRuns }).toEqual({
      emailRuns: 2,
      nameRuns: 1,
      roleRuns: 1,
      tagRuns: 1,
    })
    expect(rememberSpy).toHaveBeenLastCalledWith(
      {
        email: 'b@example.com',
        user: { name: 'Alice', role: 'admin' },
        items: [{ title: 'first' }],
      },
      'profile-form:data',
    )

    // Nested dot-path update only notifies `user.name` and triggers `useRemember`
    form.setData('user.name', 'Bob')
    flush()
    expect(form.data.user.name).toBe('Bob')
    expect({ emailRuns, nameRuns, roleRuns, tagRuns }).toEqual({
      emailRuns: 2,
      nameRuns: 2,
      roleRuns: 1,
      tagRuns: 1,
    })
    expect(rememberSpy).toHaveBeenLastCalledWith(
      {
        email: 'b@example.com',
        user: { name: 'Bob', role: 'admin' },
        items: [{ title: 'first' }],
      },
      'profile-form:data',
    )

    // Nested array bracket-path update only notifies `items[0].title`
    form.setData('items[0].title' as any, 'updated')
    flush()
    expect(form.data.items[0].title).toBe('updated')
    expect({ emailRuns, nameRuns, roleRuns, tagRuns }).toEqual({
      emailRuns: 2,
      nameRuns: 2,
      roleRuns: 1,
      tagRuns: 2,
    })
    expect(rememberSpy).toHaveBeenLastCalledWith(
      {
        email: 'b@example.com',
        user: { name: 'Bob', role: 'admin' },
        items: [{ title: 'updated' }],
      },
      'profile-form:data',
    )

    // Replacing a nested container reconciles unchanged sibling keys (`user.role` stays at 1)
    form.setData('user', { name: 'Charlie', role: 'admin' })
    flush()
    expect(form.data.user).toEqual({ name: 'Charlie', role: 'admin' })
    expect({ emailRuns, nameRuns, roleRuns, tagRuns }).toEqual({
      emailRuns: 2,
      nameRuns: 3,
      roleRuns: 1,
      tagRuns: 2,
    })
    expect(rememberSpy).toHaveBeenLastCalledWith(
      {
        email: 'b@example.com',
        user: { name: 'Charlie', role: 'admin' },
        items: [{ title: 'updated' }],
      },
      'profile-form:data',
    )

    form.post('/profile')
    expect(postSpy).toHaveBeenCalledWith(
      '/profile',
      {
        email: 'b@example.com',
        user: { name: 'Charlie', role: 'admin' },
        items: [{ title: 'updated' }],
      },
      expect.any(Object),
    )
  })

  it('setData(key, value) handles pre-flush submit, missing/non-plain/unclosed paths, literal dot keys, binary files, containers on null, and prototype guards', () => {
    const postSpy = vi.spyOn(router, 'post').mockImplementation(() => {})
    const rememberSpy = vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockReturnValue(undefined)

    // Clean form prototype-pollution guard check (top-level and nested forbidden keys)
    const cleanForm = createRoot((cleanup) => {
      dispose = cleanup
      return useForm<Record<string, any>>('clean-guard', { name: 'Ada' })
    })
    flush()
    const callsAfterMount = rememberSpy.mock.calls.length

    cleanForm.setData('__proto__', { polluted: true })
    cleanForm.setData('constructor', {})
    cleanForm.setData('prototype', {})
    cleanForm.setData('__proto__.polluted', true)
    cleanForm.setData('constructor.prototype.polluted', true)
    flush()

    expect(cleanForm.isDirty).toBe(false)
    expect(rememberSpy.mock.calls.length).toBe(callsAfterMount)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    cleanForm.post('/clean')
    expect(postSpy).toHaveBeenLastCalledWith('/clean', { name: 'Ada' }, expect.any(Object))
    dispose?.()

    // Full path-parity, non-plain intermediates, container-on-null, and pre-flush submit check
    const file = new File(['hello'], 'avatar.txt', { type: 'text/plain' })
    const origDate = new Date('2026-01-01T00:00:00.000Z')
    const origFile = new File(['orig'], 'orig.txt', { type: 'text/plain' })

    const form = createRoot((cleanup) => {
      dispose = cleanup
      return useForm<Record<string, any>>({
        'literal.key': 'initial',
        avatar: origFile,
        createdAt: origDate,
        profile: null,
        prim: 'scalar',
        mapField: null,
      })
    })

    // Literal own key with dot updates directly instead of splitting
    form.setData('literal.key', 'changed')
    // Missing nested object and array paths are created cleanly
    form.setData('deep.nested.value', 42)
    form.setData('list[0].label', 'zero')
    // Overwriting primitive and non-plain intermediates (`Date`, `File` with read-only `name`),
    // inherited `Object.prototype` keys (`toString.foo`), and unclosed bracket keys (`foo[bar`)
    form.setData('prim.child', 'ok')
    form.setData('createdAt.foo', 'bar')
    form.setData('avatar.name', 'replaced.txt')
    form.setData('toString.foo', 'safe')
    form.setData('foo[bar', 99)
    // Assigning a new plain container onto `null` must not alias caller object or store
    const nextProfile = { city: 'Boston' }
    form.setData('profile', nextProfile)
    nextProfile.city = 'MutatedOutside'
    // Assigning a `Map` must not alias between `dataRef.current` and `dataStore`
    const mapVal = new Map([['k', 1]])
    form.setData('mapField', mapVal)
    // Setting a new binary File preserves identity
    form.setData('upload', file)

    // Pre-flush synchronous submit sees exact updated payload
    form.post('/upload')
    const submitted = postSpy.mock.calls[postSpy.mock.calls.length - 1][1] as Record<string, any>
    expect(submitted['literal.key']).toBe('changed')
    expect(submitted.literal).toBeUndefined()
    expect(submitted.deep).toEqual({ nested: { value: 42 } })
    expect(submitted.list).toEqual([{ label: 'zero' }])
    expect(submitted.prim).toEqual({ child: 'ok' })
    expect(submitted.createdAt).toEqual({ foo: 'bar' })
    expect(submitted.avatar).toEqual({ name: 'replaced.txt' })
    expect(submitted.toString).toEqual({ foo: 'safe' })
    expect(submitted.foo).toEqual({ bar: 99 })
    expect(submitted.profile).toEqual({ city: 'Boston' })
    expect(submitted.upload).toBe(file)

    flush()
    // Store snapshot matches submitted payload with zero divergence
    expect(snapshot(form.data)).toEqual(submitted)
    expect(snapshot(form.data).mapField).not.toBe(submitted.mapField)
    expect((origDate as any).foo).toBeUndefined()
    expect((Object.prototype.toString as any).foo).toBeUndefined()

    // Follow-up nested mutation on newly created container and clearing back to null
    form.setData('profile.city', 'NYC')
    flush()
    expect(form.data.profile).toEqual({ city: 'NYC' })
    form.setData('profile', null)
    flush()
    expect(form.data.profile).toBeNull()

    // reset() restores original untouched Date and File defaults
    form.reset('createdAt', 'avatar')
    flush()
    expect(form.data.createdAt).toBe(origDate)
    expect(form.data.avatar).toBe(origFile)
  })

  it('setData supports Solid 2.0 draft mutator callbacks (including concise arrows, delete, proxy unwrapping), immutable callbacks, and exception safety', () => {
    const postSpy = vi.spyOn(router, 'post').mockImplementation(() => {})
    const rememberSpy = vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockReturnValue(undefined)
    const file = new File(['abc'], 'doc.txt', { type: 'text/plain' })
    const date = new Date('2026-06-01T00:00:00.000Z')

    let nameRuns = 0
    let roleRuns = 0

    const form = createRoot((cleanup) => {
      dispose = cleanup
      const f = useForm('draft-form', {
        user: { name: 'Alice', role: 'admin' },
        tags: ['a'],
        secret: 'keep-private',
        optional: 'remove-me' as string | undefined,
        avatar: null as File | null,
        createdAt: null as Date | null,
        backup: null as null | { name: string; role: string },
      }).dontRemember('secret')

      const nameMemo = createMemo(() => {
        nameRuns += 1
        return f.data.user.name
      })
      const roleMemo = createMemo(() => {
        roleRuns += 1
        return f.data.user.role
      })
      createEffect(
        () => [nameMemo(), roleMemo()],
        () => {},
      )

      return f
    })

    flush()
    expect({ nameRuns, roleRuns }).toEqual({ nameRuns: 1, roleRuns: 1 })

    // Solid 2.0 block draft mutator (returns void) updates fine-grained and synchronously
    form.setData((draft) => {
      draft.user.name = 'Reza'
      draft.tags.push('solid')
      delete draft.optional
      // Assigning a live Solid store proxy into draft must be unwrapped cleanly
      draft.backup = form.data.user
    })

    // Synchronous read-after-write before flush() must submit updated data without deleted key
    form.post('/users')
    expect(postSpy).toHaveBeenCalledTimes(1)
    const firstPayload = postSpy.mock.calls[0][1] as Record<string, any>
    expect(firstPayload).toEqual({
      user: { name: 'Reza', role: 'admin' },
      tags: ['a', 'solid'],
      secret: 'keep-private',
      avatar: null,
      createdAt: null,
      backup: { name: 'Alice', role: 'admin' },
    })
    expect('optional' in firstPayload).toBe(false)

    flush()
    expect(form.data.user.name).toBe('Reza')
    expect(form.data.tags).toEqual(['a', 'solid'])
    expect('optional' in form.data).toBe(false)
    expect(form.isDirty).toBe(true)
    expect({ nameRuns, roleRuns }).toEqual({ nameRuns: 2, roleRuns: 1 })
    expect(rememberSpy).toHaveBeenLastCalledWith(
      {
        user: { name: 'Reza', role: 'admin' },
        tags: ['a', 'solid'],
        avatar: null,
        createdAt: null,
        backup: { name: 'Alice', role: 'admin' },
      },
      'draft-form:data',
    )

    // Concise arrow draft mutators returning primitives, null, File, Date, or spliced array
    form.setData((d) => {
      void d.tags.push('v2')
    })
    ;(form.setData as any)((d: any) => d.tags.push('concise'))
    ;(form.setData as any)((d: any) => (d.user.name = 'Concise'))
    ;(form.setData as any)((d: any) => (d.avatar = file))
    ;(form.setData as any)((d: any) => (d.createdAt = date))
    ;(form.setData as any)((d: any) => (d.backup = null))
    ;(form.setData as any)((d: any) => d.tags.splice(0, 1))
    flush()

    expect(form.data.user.name).toBe('Concise')
    expect(form.data.tags).toEqual(['solid', 'v2', 'concise'])
    expect(form.data.avatar).toBe(file)
    expect(form.data.createdAt).toBe(date)
    expect(form.data.backup).toBeNull()

    // Throwing inside a draft callback leaves store, dataRef, and useRemember untouched
    const rememberCountBeforeThrow = rememberSpy.mock.calls.length
    expect(() => {
      form.setData((draft) => {
        draft.user.name = 'Corrupted'
        throw new Error('draft failure')
      })
    }).toThrow('draft failure')
    flush()
    expect(form.data.user.name).toBe('Concise')
    expect(rememberSpy.mock.calls.length).toBe(rememberCountBeforeThrow)
    form.post('/users-after-throw')
    expect((postSpy.mock.calls[postSpy.mock.calls.length - 1][1] as any).user.name).toBe('Concise')

    // Setting undefined via setData(key, undefined) updates store and dataRef
    form.setData('user.name', undefined as any)
    flush()
    expect(form.data.user.name).toBeUndefined()

    // Existing immutable callback returning a new object still works identically
    form.setData((prev) => ({
      ...prev,
      user: { ...prev.user, name: 'Sara' },
    }))
    flush()
    expect(form.data.user.name).toBe('Sara')
    expect(roleRuns).toBe(1)

    // reset() restores defaults cleanly after draft mutations
    form.reset()
    flush()
    expect(form.data.user.name).toBe('Alice')
    expect(form.data.tags).toEqual(['a'])
    expect(form.data.optional).toBe('remove-me')
    expect(form.isDirty).toBe(false)
  })

  it('useRemember restore followed by setData(key, value) and draft mutation preserves dontRemember exclusions', () => {
    const postSpy = vi.spyOn(router, 'post').mockImplementation(() => {})
    const rememberSpy = vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockImplementation((key?: string) => {
      if (key === 'edit-form:data') {
        return { name: 'Restored', user: { role: 'editor' } }
      }
      return undefined
    })

    const form = createRoot((cleanup) => {
      dispose = cleanup
      return useForm('edit-form', {
        name: 'Initial',
        password: '',
        user: { role: 'viewer', secret: '' },
      }).dontRemember('password', 'user.secret')
    })

    flush()
    expect(form.data.name).toBe('Restored')
    expect(form.data.user.role).toBe('editor')

    form.setData('user.role', 'admin')
    form.setData('password', 'pw123')
    form.setData((draft) => {
      draft.name = 'Updated'
      draft.user.secret = 'top-secret'
    })
    flush()

    expect(form.data).toEqual({
      name: 'Updated',
      password: 'pw123',
      user: { role: 'admin', secret: 'top-secret' },
    })
    expect(rememberSpy).toHaveBeenLastCalledWith({ name: 'Updated', user: { role: 'admin' } }, 'edit-form:data')

    form.post('/edit')
    expect(postSpy).toHaveBeenLastCalledWith(
      '/edit',
      { name: 'Updated', password: 'pw123', user: { role: 'admin', secret: 'top-secret' } },
      expect.any(Object),
    )
  })

  it('withPrecognition validate() reads synchronous draft mutations and transform output without Solid 2.0 dev warnings', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    let exposedForm!: ReturnType<typeof useForm<{ user: { email: string } }>>
    let validateSpy!: ReturnType<typeof vi.spyOn>

    function PrecognitiveComponent() {
      const form = useForm('post', '/users', { user: { email: '' } })
      form.transform((data) => ({
        user: { email: data.user.email.trim().toLowerCase() },
      }))
      exposedForm = form as any
      validateSpy = vi.spyOn(form.validator(), 'validate').mockImplementation(() => form.validator())

      return (
        <div>
          <span data-testid="email">{form.data.user.email}</span>
          <button
            data-testid="update-btn"
            onClick={() => {
              form.setData((draft) => {
                draft.user.email = '  ADA@EXAMPLE.COM  '
              })
              form.validate('user.email')
            }}
          >
            Update
          </button>
        </div>
      )
    }

    dispose = render(() => <PrecognitiveComponent />, container)
    flush()

    const btn = container.querySelector('[data-testid="update-btn"]') as HTMLButtonElement
    btn.click()
    flush()

    expect(validateSpy).toHaveBeenCalledWith('user.email', 'ada@example.com', undefined)
    expect(container.querySelector('[data-testid="email"]')?.textContent).toBe('  ADA@EXAMPLE.COM  ')
    expect(exposedForm.data.user.email).toBe('  ADA@EXAMPLE.COM  ')

    const diagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(
      diagnostics.filter(
        (m) =>
          m.includes('STRICT_READ_UNTRACKED') ||
          m.includes('REACTIVE_WRITE_IN_OWNED_SCOPE') ||
          m.includes('STORE_WRITE_OUTSIDE_SETTER'),
      ),
    ).toEqual([])
  })

  it('useHttp supports Solid 2.0 draft mutator callbacks, reactive data/isDirty, and useRemember', async () => {
    const requestMock = vi.fn().mockResolvedValue({
      status: 200,
      data: JSON.stringify({ ok: true }),
      headers: {},
    })
    vi.spyOn(http, 'getClient').mockReturnValue({ request: requestMock } as any)
    const rememberSpy = vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockReturnValue(undefined)

    const req = createRoot((cleanup) => {
      dispose = cleanup
      return useHttp('http-draft', { filters: { query: 'initial' }, page: 1 })
    })

    req.setData((draft) => {
      draft.filters.query = 'solid-2'
      draft.page = 2
    })

    // Check reactive store and isDirty before submit resets defaults
    flush()
    expect(req.data).toEqual({ filters: { query: 'solid-2' }, page: 2 })
    expect(req.isDirty).toBe(true)

    await req.post('/api/search')
    flush()

    expect(requestMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(requestMock.mock.calls[0][0].data)).toEqual({
      filters: { query: 'solid-2' },
      page: 2,
    })
    expect(rememberSpy).toHaveBeenCalledWith({ filters: { query: 'solid-2' }, page: 2 }, 'http-draft:data')
  })

  it('setData(key, value) bounds array indices to <= 2^32-2 and preserves array non-index properties across dataRef and dataStore', () => {
    const postSpy = vi.spyOn(router, 'post').mockImplementation(() => {})

    const form = createRoot((cleanup) => {
      dispose = cleanup
      return useForm<Record<string, any>>({ items: [1, 2] })
    })

    // Numeric keys >= 2^32 - 1 (timestamps / 64-bit IDs / 4294967295) must allocate plain objects, not arrays
    form.setData('large.4294967295', 'max-plus-one')
    form.setData('records.1700000000000', 'timestamp-val')
    // Non-index property on an existing array must stay synchronized after subsequent indexed updates
    form.setData('items.foo', 'bar')
    form.setData('items.0', 99)
    flush()

    expect(Array.isArray(form.data.large)).toBe(false)
    expect(Array.isArray(form.data.records)).toBe(false)
    expect(form.data.large['4294967295']).toBe('max-plus-one')
    expect(form.data.records['1700000000000']).toBe('timestamp-val')

    const snap = snapshot(form.data)
    form.post('/indices')
    const submitted = postSpy.mock.calls[0][1] as Record<string, any>
    expect(snap).toEqual(submitted)
    expect(snap.items.foo).toBe('bar')
    expect(submitted.items.foo).toBe('bar')
    expect(submitted.items[0]).toBe(99)
  })

  it('isolates setDefaults from precognition validator reset, clones setError arrays, and isolates mutating transform callbacks', () => {
    const postSpy = vi.spyOn(router, 'post').mockImplementation(() => {})

    const precogForm = createRoot((cleanup) => {
      dispose = cleanup
      return useForm('post', '/users', { name: 'Alice' } as {
        name: string
        address?: { city?: string }
      }).withAllErrors()
    })

    precogForm.setDefaults()
    precogForm.reset('address.city' as any)
    flush()
    expect(precogForm.isDirty).toBe(false)
    expect(snapshot(precogForm.data)).toEqual({ name: 'Alice' })
    precogForm.reset()
    flush()
    expect(snapshot(precogForm.data)).toEqual({ name: 'Alice' })

    // External mutation of an array passed to setError must not alias internal or validator error state
    const errs = ['Required']
    precogForm.setError('name', errs as unknown as string)
    errs.push('MutatedOutside')
    flush()
    expect(precogForm.errors.name).toEqual(['Required'])
    expect(precogForm.validator().errors().name).toEqual(['Required'])
    precogForm.clearErrors('address.city' as any)
    flush()
    expect(precogForm.errors.name).toEqual(['Required'])
    dispose?.()

    // In-place mutating transform callback must not desync dataRef.current from dataStore
    const form = createRoot((cleanup) => {
      dispose = cleanup
      return useForm({ user: { name: '  Alice  ' }, note: '' })
    })
    form.transform((data) => {
      data.user.name = data.user.name.trim()
      return data
    })
    form.post('/trim')
    expect(postSpy).toHaveBeenLastCalledWith('/trim', { user: { name: 'Alice' }, note: '' }, expect.any(Object))

    form.setData('note', 'hello')
    flush()
    expect(form.data.user.name).toBe('  Alice  ')
    expect(form.isDirty).toBe(true)
    form.transform((data) => data)
    form.post('/raw')
    expect(postSpy).toHaveBeenLastCalledWith('/raw', { user: { name: '  Alice  ' }, note: 'hello' }, expect.any(Object))
  })

  it('preserves FileList by reference across setData(key, value), draft callback, and reset', () => {
    const input = document.createElement('input')
    input.type = 'file'
    const files = input.files as FileList

    const form = createRoot((cleanup) => {
      dispose = cleanup
      return useForm<{ attachments: any }>({ attachments: null })
    })

    form.setData('attachments', files)
    flush()
    expect(form.data.attachments).toBe(files)

    form.setData((draft) => {
      draft.attachments = null
    })
    flush()
    expect(form.data.attachments).toBeNull()

    form.setData((draft) => {
      draft.attachments = files
    })
    flush()
    expect(form.data.attachments).toBe(files)

    form.reset('attachments')
    flush()
    expect(form.data.attachments).toBeNull()
  })

  it('replaces nested containers across object <-> array kind changes while keeping store and payload in sync', () => {
    const postSpy = vi.spyOn(router, 'post').mockImplementation(() => {})
    let unchangedRuns = 0

    const form = createRoot((cleanup) => {
      dispose = cleanup
      const f = useForm<{ keep: string; target: any }>({
        keep: 'stable',
        target: { name: 'Alice', role: 'admin' },
      })
      createEffect(
        () => f.data.keep,
        () => {
          unchangedRuns += 1
        },
      )
      return f
    })

    flush()
    expect(unchangedRuns).toBe(1)

    // Object -> Array replacement
    form.setData('target', ['a', 'b'])
    flush()
    expect(Array.isArray(form.data.target)).toBe(true)
    expect(snapshot(form.data)).toEqual({ keep: 'stable', target: ['a', 'b'] })
    expect(unchangedRuns).toBe(1)

    form.post('/kind-array')
    expect(postSpy).toHaveBeenLastCalledWith('/kind-array', { keep: 'stable', target: ['a', 'b'] }, expect.any(Object))

    // Array -> Object replacement
    form.setData('target', { name: 'Bob', role: 'editor' })
    flush()
    expect(Array.isArray(form.data.target)).toBe(false)
    expect(snapshot(form.data)).toEqual({ keep: 'stable', target: { name: 'Bob', role: 'editor' } })
    expect(unchangedRuns).toBe(1)

    form.post('/kind-object')
    expect(postSpy).toHaveBeenLastCalledWith(
      '/kind-object',
      { keep: 'stable', target: { name: 'Bob', role: 'editor' } },
      expect.any(Object),
    )
  })
})
