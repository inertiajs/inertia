import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { config } from '../src/config'
import { decryptHistory, encryptHistory, historySessionStorageKeys } from '../src/encryption'
import { history } from '../src/history'

const page = { component: 'Users/Show', props: { name: 'John Doe', emoji: '😃' }, url: '/users/1', version: null }

describe('history encryption', () => {
  let storage: Map<string, string>

  beforeEach(() => {
    storage = new Map()

    vi.stubGlobal('window', {
      crypto: globalThis.crypto,
      sessionStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('decrypts what it encrypted', async () => {
    expect(await decryptHistory(await encryptHistory(page))).toEqual(page)
  })

  it('gives every entry its own IV', async () => {
    const first = new Uint8Array(await encryptHistory(page))
    const second = new Uint8Array(await encryptHistory(page))

    expect(first.subarray(0, 12)).not.toEqual(second.subarray(0, 12))
    expect(first.subarray(12)).not.toEqual(second.subarray(12))
    expect(storage.has(historySessionStorageKeys.iv)).toBe(false)
  })

  it('does not decrypt entries from earlier versions that used a shared IV', async () => {
    await encryptHistory(page)

    const rawKey = new Uint8Array(JSON.parse(storage.get(historySessionStorageKeys.key)!))
    const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt'])
    const sharedIv = crypto.getRandomValues(new Uint8Array(12))
    const legacyEntry = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: sharedIv },
      key,
      new TextEncoder().encode(JSON.stringify(page)),
    )

    storage.set(historySessionStorageKeys.iv, JSON.stringify(Array.from(sharedIv)))

    await expect(decryptHistory(legacyEntry)).rejects.toThrow()
  })

  it('starts a new key when an earlier version left a shared IV behind', async () => {
    const earlierEntry = await encryptHistory(page)
    const earlierKey = storage.get(historySessionStorageKeys.key)

    storage.set(historySessionStorageKeys.iv, JSON.stringify(Array.from(crypto.getRandomValues(new Uint8Array(12)))))

    const entry = await encryptHistory(page)

    expect(storage.get(historySessionStorageKeys.key)).not.toBe(earlierKey)
    expect(storage.has(historySessionStorageKeys.iv)).toBe(false)
    expect(await decryptHistory(entry)).toEqual(page)
    await expect(decryptHistory(earlierEntry)).rejects.toThrow()
  })

  it('does not decrypt entries after the key has been cleared', async () => {
    const entry = await encryptHistory(page)

    storage.delete(historySessionStorageKeys.key)

    await expect(decryptHistory(entry)).rejects.toThrow('Unable to decrypt history')
  })
})

describe('history encryption across tabs', () => {
  let cookies: Map<string, string>
  let tabs: Record<'first' | 'second', Map<string, string>>

  // Every tab has its own session storage, but they all share the cookie jar
  const switchTo = (tab: keyof typeof tabs) => {
    const storage = tabs[tab]

    vi.stubGlobal('window', {
      crypto: globalThis.crypto,
      location: { protocol: 'https:' },
      sessionStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    })
  }

  beforeEach(() => {
    cookies = new Map()
    tabs = { first: new Map(), second: new Map() }

    vi.stubGlobal('document', {
      get cookie() {
        return Array.from(cookies, ([name, value]) => `${name}=${value}`).join('; ')
      },
      set cookie(cookie: string) {
        const [name, value] = cookie.split(';')[0].split('=')
        cookies.set(name, value)
      },
    })

    config.set('history.clearAcrossTabs', true)
    switchTo('first')
  })

  afterEach(() => {
    config.set('history.clearAcrossTabs', false)
    vi.unstubAllGlobals()
  })

  it('does not decrypt entries in a tab after another tab cleared history', async () => {
    const firstEntry = await encryptHistory(page)

    switchTo('second')
    const secondEntry = await encryptHistory(page)
    history.clear()
    const entryAfterClear = await encryptHistory(page)

    expect(await decryptHistory(entryAfterClear)).toEqual(page)
    await expect(decryptHistory(secondEntry)).rejects.toThrow()

    switchTo('first')
    await expect(decryptHistory(firstEntry)).rejects.toThrow('Unable to decrypt history')
    expect(tabs.first.has(historySessionStorageKeys.key)).toBe(false)

    // The first tab starts over under the new cookie value, which leaves the second tab's key intact
    const firstEntryAfterClear = await encryptHistory(page)

    expect(await decryptHistory(firstEntryAfterClear)).toEqual(page)
    switchTo('second')
    expect(await decryptHistory(entryAfterClear)).toEqual(page)
  })

  it('does not decrypt entries once the cookie is gone', async () => {
    const entry = await encryptHistory(page)

    cookies.clear()

    await expect(decryptHistory(entry)).rejects.toThrow('Unable to decrypt history')
  })

  it('does not decrypt entries and warns when there is more than one history cookie', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const entry = await encryptHistory(page)

    vi.stubGlobal('document', { cookie: `inertia_history=${cookies.get('inertia_history')}; inertia_history=other` })

    await expect(decryptHistory(entry)).rejects.toThrow('Unable to decrypt history')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Found more than one inertia_history cookie'))

    warn.mockRestore()
  })

  it('does not decrypt entries encrypted before the option was enabled', async () => {
    config.set('history.clearAcrossTabs', false)
    const entry = await encryptHistory(page)

    expect(cookies.size).toBe(0)

    config.set('history.clearAcrossTabs', true)
    switchTo('second')
    await encryptHistory(page)
    switchTo('first')

    await expect(decryptHistory(entry)).rejects.toThrow('Unable to decrypt history')
  })
})
