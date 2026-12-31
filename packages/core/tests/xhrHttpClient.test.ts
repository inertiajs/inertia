import { getEventListeners } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpCancelledError, HttpNetworkError } from '../src/httpErrors'
import { XhrHttpClient } from '../src/xhrHttpClient'

class FakeXMLHttpRequest {
  static instances: FakeXMLHttpRequest[] = []
  static throwOnNextSend = false

  public upload = {}
  public status = 200
  public responseText = ''
  public onabort: (() => void) | null = null
  public onerror: (() => void) | null = null
  public onload: (() => void) | null = null
  public aborted = false

  constructor() {
    FakeXMLHttpRequest.instances.push(this)
  }

  open() {}
  setRequestHeader() {}
  getAllResponseHeaders() {
    return ''
  }
  send() {
    if (FakeXMLHttpRequest.throwOnNextSend) {
      FakeXMLHttpRequest.throwOnNextSend = false
      throw new Error('send failed')
    }
  }
  abort() {
    this.aborted = true
    this.onabort?.()
  }
  respond(status = 200, responseText = 'ok') {
    this.status = status
    this.responseText = responseText
    this.onload?.()
  }
  fail() {
    this.onerror?.()
  }
}

const waitForRequest = async (index = 0): Promise<FakeXMLHttpRequest> => {
  await vi.waitFor(() => expect(FakeXMLHttpRequest.instances).toHaveLength(index + 1))
  return FakeXMLHttpRequest.instances[index]
}

describe('XhrHttpClient', () => {
  beforeEach(() => {
    FakeXMLHttpRequest.instances = []
    FakeXMLHttpRequest.throwOnNextSend = false
    vi.stubGlobal('XMLHttpRequest', FakeXMLHttpRequest)
    vi.stubGlobal('document', { cookie: '' })
    vi.stubGlobal('window', { location: new URL('http://localhost/users') })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('removes the abort listener after a successful request', async () => {
    const controller = new AbortController()
    const client = new XhrHttpClient()
    const response = client.request({ method: 'get', url: '/users', signal: controller.signal })

    const xhr = await waitForRequest()
    expect(getEventListeners(controller.signal, 'abort')).toHaveLength(1)

    xhr.respond(200, 'ok')

    await expect(response).resolves.toEqual({ status: 200, data: 'ok', headers: {} })
    expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0)
  })

  it('removes the abort listener after a network error', async () => {
    const controller = new AbortController()
    const client = new XhrHttpClient()
    const response = client.request({ method: 'get', url: '/users', signal: controller.signal })

    const xhr = await waitForRequest()
    xhr.fail()

    await expect(response).rejects.toBeInstanceOf(HttpNetworkError)
    expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0)
  })

  it('removes the abort listener after a request is aborted', async () => {
    const controller = new AbortController()
    const client = new XhrHttpClient()
    const response = client.request({ method: 'get', url: '/users', signal: controller.signal })

    const xhr = await waitForRequest()
    controller.abort()

    expect(xhr.aborted).toBe(true)
    await expect(response).rejects.toBeInstanceOf(HttpCancelledError)
    expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0)
  })

  it('removes the abort listener when sending the request throws', async () => {
    FakeXMLHttpRequest.throwOnNextSend = true
    const controller = new AbortController()
    const client = new XhrHttpClient()
    const response = client.request({ method: 'get', url: '/users', signal: controller.signal })

    await expect(response).rejects.toThrow('send failed')
    expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0)
  })

  it('does not retain listeners across requests that share a signal', async () => {
    const controller = new AbortController()
    const client = new XhrHttpClient()

    for (let index = 0; index < 2; index++) {
      const response = client.request({ method: 'get', url: '/users', signal: controller.signal })
      const xhr = await waitForRequest(index)

      xhr.respond()

      await response
      expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0)
    }
  })
})
