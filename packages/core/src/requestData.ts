import { stringifyJson } from './json'

export function isFormDataRequestBody(value: unknown): value is FormData {
  return typeof FormData !== 'undefined' && value instanceof FormData
}

export function isRawRequestBody(value: unknown): value is XMLHttpRequestBodyInit {
  return (
    typeof value === 'string' ||
    isFormDataRequestBody(value) ||
    (typeof Blob !== 'undefined' && value instanceof Blob) ||
    (typeof ArrayBuffer !== 'undefined' && value instanceof ArrayBuffer) ||
    (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(value)) ||
    (typeof URLSearchParams !== 'undefined' && value instanceof URLSearchParams)
  )
}

/**
 * Request handlers run before the body is encoded, so JSON data is handed over
 * as a copy that no longer changes along with the original. Big integers become
 * their digits, since the HTTP clients would throw on a BigInt. Anything other
 * than an object or array may be a body the client knows how to send as is.
 */
export function toRequestData(data: unknown): unknown {
  const type = Object.prototype.toString.call(data)

  if (type !== '[object Object]' && type !== '[object Array]') {
    return data
  }

  return JSON.parse(stringifyJson(data))
}
