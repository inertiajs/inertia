import { config } from './config'
import { parsePage, stringifyPage } from './json'
import { SessionStorage } from './sessionStorage'
import { uid } from './uid'

const ivLength = 12
const historyCookieName = 'inertia_history'
let warnedAboutHistoryCookie = false

const warnAboutHistoryCookie = (message: string): void => {
  if (!warnedAboutHistoryCookie) {
    warnedAboutHistoryCookie = true
    console.warn(message)
  }
}

export const encryptHistory = async (data: any): Promise<ArrayBuffer> => {
  if (typeof window === 'undefined') {
    throw new Error('Unable to encrypt history')
  }

  // A shared IV means an earlier version encrypted entries in this tab, so we start
  // over with a key that has never been used with a repeated IV.
  if (SessionStorage.exists(historySessionStorageKeys.iv)) {
    removeHistoryKey()
  }

  const storedKey = await getKeyFromSessionStorage()
  const key = await getOrCreateKey(storedKey)

  if (!key) {
    throw new Error('Unable to encrypt history')
  }

  // AES-GCM must never reuse an IV under the same key, so every entry gets
  // its own, stored in front of the ciphertext for decryption.
  const iv = window.crypto.getRandomValues(new Uint8Array(ivLength))
  const encrypted = new Uint8Array(await encryptData(iv, key, data))
  const entry = new Uint8Array(iv.length + encrypted.length)

  entry.set(iv)
  entry.set(encrypted, iv.length)

  return entry.buffer
}

export const historySessionStorageKeys = {
  key: 'historyKey',
  iv: 'historyIv',
  generation: 'historyGeneration',
}

const removeHistoryKey = (): void => {
  Object.values(historySessionStorageKeys).forEach((key) => SessionStorage.remove(key))
}

export const clearHistoryKey = (): void => {
  removeHistoryKey()

  if (config.get('history.clearAcrossTabs') && typeof document !== 'undefined') {
    writeHistoryCookie()
  }
}

// Session storage belongs to one tab on one origin, so clearing it leaves the keys of other tabs and
// subdomains intact. With `history.clearAcrossTabs`, each key remembers the cookie value it was created
// under, and every clear writes a new value, which makes the keys of all other tabs stale.
const historyCookieValues = (): string[] =>
  document.cookie
    .split(/;\s*/)
    .filter((cookie) => cookie.startsWith(`${historyCookieName}=`))
    .map((cookie) => cookie.slice(historyCookieName.length + 1))

const writeHistoryCookie = (): void => {
  const domain = config.get('history.clearAcrossTabs')
  const value = uid()

  document.cookie = [
    `${historyCookieName}=${value}`,
    'Path=/',
    'SameSite=Lax',
    ...(typeof domain === 'string' ? [`Domain=${domain}`] : []),
    ...(window.location.protocol === 'https:' ? ['Secure'] : []),
  ].join('; ')

  // A blocked cookie or a domain the browser rejects leaves every key stale, which is safe but means
  // every history entry is fetched from the server again.
  if (historyCookieValues().join() !== value) {
    warnAboutHistoryCookie(`Unable to set the ${historyCookieName} cookie. Check the history.clearAcrossTabs option.`)
  }
}

const historyKeyIsStale = (): boolean => {
  if (
    typeof document === 'undefined' ||
    !config.get('history.clearAcrossTabs') ||
    !SessionStorage.exists(historySessionStorageKeys.key)
  ) {
    return false
  }

  const generation = SessionStorage.get(historySessionStorageKeys.generation)
  const values = historyCookieValues()

  // A host-only cookie and a domain cookie with the same name, e.g. after changing the domain, make every key stale
  if (values.length > 1) {
    warnAboutHistoryCookie(
      `Found more than one ${historyCookieName} cookie, so encrypted history is always fetched from the server again. Remove the cookie that doesn't match the history.clearAcrossTabs option.`,
    )
  }

  // A missing cookie counts as a clear too, otherwise a key would become valid again once the cookie expires
  return values.length === 0 || values.some((value) => value !== generation)
}

// Returns whether this tab held a key from before history was cleared in another tab or on another subdomain
export const discardStaleHistoryKey = (): boolean => {
  if (!historyKeyIsStale()) {
    return false
  }

  removeHistoryKey()

  return true
}

const saveGeneration = (): void => {
  if (!config.get('history.clearAcrossTabs')) {
    return
  }

  if (historyCookieValues().length === 0) {
    writeHistoryCookie()
  }

  SessionStorage.set(historySessionStorageKeys.generation, historyCookieValues()[0] ?? null)
}

export const decryptHistory = async (data: ArrayBuffer): Promise<any> => {
  const storedKey = await getKeyFromSessionStorage()

  if (!storedKey) {
    throw new Error('Unable to decrypt history')
  }

  // Entries from earlier versions have no IV in front of the ciphertext, so they fail
  // the AES-GCM tag check here and are fetched from the server again instead.
  const entry = new Uint8Array(data)

  return await decryptData(entry.subarray(0, ivLength), storedKey, entry.subarray(ivLength))
}

const encryptData = async (iv: BufferSource, key: CryptoKey, data: any) => {
  if (typeof window === 'undefined') {
    throw new Error('Unable to encrypt history')
  }

  if (typeof window.crypto.subtle === 'undefined') {
    console.warn('Encryption is not supported in this environment. SSL is required.')

    return Promise.resolve(data)
  }

  const textEncoder = new TextEncoder()
  const str = stringifyPage(data)
  const encoded = new Uint8Array(str.length * 3)

  const result = textEncoder.encodeInto(str, encoded)

  return window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    key,
    encoded.subarray(0, result.written),
  )
}

const decryptData = async (iv: BufferSource, key: CryptoKey, data: any) => {
  if (typeof window.crypto.subtle === 'undefined') {
    console.warn('Decryption is not supported in this environment. SSL is required.')

    return Promise.resolve(data)
  }

  const decrypted = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    key,
    data,
  )

  return parsePage(new TextDecoder().decode(decrypted))
}

const createKey = async () => {
  if (typeof window.crypto.subtle === 'undefined') {
    console.warn('Encryption is not supported in this environment. SSL is required.')

    return Promise.resolve(null)
  }

  return window.crypto.subtle.generateKey(
    {
      name: 'AES-GCM',
      length: 256,
    },
    true,
    ['encrypt', 'decrypt'],
  )
}

const saveKey = async (key: CryptoKey) => {
  if (typeof window.crypto.subtle === 'undefined') {
    console.warn('Encryption is not supported in this environment. SSL is required.')

    return Promise.resolve()
  }

  const keyData = await window.crypto.subtle.exportKey('raw', key)

  SessionStorage.set(historySessionStorageKeys.key, Array.from(new Uint8Array(keyData)))
  saveGeneration()
}

const getOrCreateKey = async (key: CryptoKey | null) => {
  if (key) {
    return key
  }

  const newKey = await createKey()

  if (!newKey) {
    return null
  }

  await saveKey(newKey)

  return newKey
}

const getKeyFromSessionStorage = async (): Promise<CryptoKey | null> => {
  if (discardStaleHistoryKey()) {
    return null
  }

  const stringKey = SessionStorage.get(historySessionStorageKeys.key)

  if (!stringKey) {
    return null
  }

  const key = await window.crypto.subtle.importKey(
    'raw',
    new Uint8Array(stringKey),
    {
      name: 'AES-GCM',
      length: 256,
    },
    true,
    ['encrypt', 'decrypt'],
  )

  return key
}
