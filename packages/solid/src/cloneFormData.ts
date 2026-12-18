import { cloneDeepWith } from 'es-toolkit'
import { snapshot } from 'solid-js'

function isBinaryValue(value: unknown): boolean {
  // Preserve `File`, `Blob`, and `FileList` by reference: `FileList` is a host
  // DOM object whose internal slot cannot be recreated by `cloneDeepWith`, and
  // `@inertiajs/core`'s `isFile()` treats it as a binary file value.
  return (
    (typeof File !== 'undefined' && value instanceof File) ||
    (typeof Blob !== 'undefined' && value instanceof Blob) ||
    (typeof FileList !== 'undefined' && value instanceof FileList)
  )
}

function isPlainObject(value: object): boolean {
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function cloneValue<T>(value: T, seen: Map<object, unknown>): T {
  if (value === null || typeof value !== 'object') {
    return value
  }
  if (value instanceof Date || isBinaryValue(value)) {
    return value
  }

  const raw = snapshot(value) as object
  if (seen.has(value)) {
    return seen.get(value) as T
  }
  if (raw !== value && seen.has(raw)) {
    return seen.get(raw) as T
  }

  const remember = <U>(copy: U): U => {
    seen.set(value, copy)
    if (raw !== value) {
      seen.set(raw, copy)
    }
    return copy
  }

  if (Array.isArray(raw)) {
    const copy: unknown[] = []
    copy.length = raw.length
    remember(copy)
    for (const key of Reflect.ownKeys(raw)) {
      if (key === 'length') {
        continue
      }
      const desc = Object.getOwnPropertyDescriptor(raw, key)
      if (desc?.enumerable) {
        Object.defineProperty(copy, key, {
          value: cloneValue((raw as unknown as Record<PropertyKey, unknown>)[key], seen),
          writable: true,
          enumerable: true,
          configurable: true,
        })
      }
    }
    return copy as T
  }

  if (raw instanceof Map) {
    const copy = remember(new Map())
    for (const [k, v] of raw.entries()) {
      copy.set(cloneValue(k, seen), cloneValue(v, seen))
    }
    return copy as T
  }

  if (raw instanceof Set) {
    const copy = remember(new Set())
    for (const v of raw.values()) {
      copy.add(cloneValue(v, seen))
    }
    return copy as T
  }

  const proto = Object.getPrototypeOf(raw)
  if (proto === Object.prototype || proto === null) {
    const copy: Record<PropertyKey, unknown> = remember(proto === null ? Object.create(null) : {})
    for (const key of Reflect.ownKeys(raw)) {
      const desc = Object.getOwnPropertyDescriptor(raw, key)
      if (desc?.enumerable) {
        Object.defineProperty(copy, key, {
          value: cloneValue((raw as Record<PropertyKey, unknown>)[key], seen),
          writable: true,
          enumerable: true,
          configurable: true,
        })
      }
    }
    return copy as T
  }

  let innerStack: Map<object, unknown> | undefined
  const syncStack = (stack: Map<object, unknown>) => {
    for (const [source, cloned] of stack) {
      if (!seen.has(source)) {
        seen.set(source, cloned)
        if (source === raw && raw !== value) {
          seen.set(value, cloned)
        }
      }
    }
  }

  const result = cloneDeepWith(raw, (v, _key, _obj, stack) => {
    innerStack = stack
    if (v instanceof Date || isBinaryValue(v)) {
      return v
    }
    if (v && typeof v === 'object' && v !== raw) {
      const unwrapped = snapshot(v) as object
      if (
        seen.has(v) ||
        unwrapped !== v ||
        Array.isArray(unwrapped) ||
        unwrapped instanceof Map ||
        unwrapped instanceof Set ||
        isPlainObject(unwrapped)
      ) {
        syncStack(stack)
        return cloneValue(v, seen)
      }
    }
  }) as T
  if (innerStack) {
    syncStack(innerStack)
  }
  return remember(result)
}

/**
 * Deep-clones form/page data while preserving `Date`, `File`, and `Blob` references intact
 * and unwrapping Solid 2.0 store proxies via `snapshot()` with shared cycle/reference tracking.
 * Preserving binary instances avoids `lastModified` loss, Node 22 `Illegal invocation`
 * errors from copying internal symbols, broken `isEqual` (`isDirty`) checks, and spurious
 * Solid store invalidations during `reconcile`. Unwrapping store proxies avoids leaking
 * reactive traps or internal `$PROXY` symbols when callers spread `form.data` into `setData`.
 */
export function cloneFormData<T>(value: T): T {
  return cloneValue(value, new Map())
}
