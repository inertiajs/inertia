import { afterEach, describe, expect, it, vi } from 'vitest'
import { axiosAdapter } from '../src/axiosHttpClient'
import { http } from '../src/http'

describe('AxiosHttpClient', () => {
  let removeHandler: (() => void) | undefined

  afterEach(() => removeHandler?.())

  it('converts big integers added by a request handler to their digits', async () => {
    const instance = vi.fn(async (_config: { data?: unknown }) => ({ status: 200, data: '', headers: {} }))

    removeHandler = http.onRequest((config) => ({
      ...config,
      data: { ...(config.data as object), id: 900719925474099988n },
    }))

    await axiosAdapter(instance).request({ method: 'post', url: '/', data: { name: 'John' } })

    expect(instance.mock.calls[0][0].data).toEqual({ name: 'John', id: '900719925474099988' })
  })

  it('passes raw request bodies through untouched', async () => {
    const instance = vi.fn(async (_config: { data?: unknown }) => ({ status: 200, data: '', headers: {} }))
    const data = new URLSearchParams({ name: 'John' })

    await axiosAdapter(instance).request({ method: 'post', url: '/', data })

    expect(instance.mock.calls[0][0].data).toBe(data)
  })
})
