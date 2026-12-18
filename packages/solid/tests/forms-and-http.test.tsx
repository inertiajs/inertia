import { http, router } from '@inertiajs/core'
import { render } from '@solidjs/web'
import { createRoot, flush, onSettled, createSignal } from 'solid-js'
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
})
