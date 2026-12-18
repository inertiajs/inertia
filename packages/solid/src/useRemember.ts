import { router } from '@inertiajs/core'
import { isServer } from '@solidjs/web'
import { unset } from 'es-toolkit/compat'
import { Accessor, createEffect, createSignal, Setter, untrack } from 'solid-js'
import { cloneFormData } from './cloneFormData'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function mergeRestoredWithDefaults<T>(defaults: T, restored: T): T {
  if (!isPlainObject(defaults) || !isPlainObject(restored)) {
    return restored
  }

  const merged: Record<string, unknown> = cloneFormData(defaults)

  for (const prop of Object.keys(restored)) {
    if (prop === '__proto__' || prop === 'constructor' || prop === 'prototype') {
      continue
    }
    const defaultValue = Object.hasOwn(merged, prop) ? merged[prop] : undefined
    const restoredValue = restored[prop]
    merged[prop] =
      isPlainObject(defaultValue) && isPlainObject(restoredValue)
        ? mergeRestoredWithDefaults(defaultValue, restoredValue)
        : restoredValue
  }

  return merged as T
}

// `mergeDefaults` defaults to `false` so standalone callers can delete keys without them
// resurrecting from `initialState`; `useForm`/`useHttp` pass `true` for `:data` so
// `dontRemember` keys restore to their default values on Back navigation.
export default function useRemember<State>(
  initialState: State,
  key?: string,
  getExcludeKeys?: () => string[],
  mergeDefaults = false,
): [Accessor<State>, Setter<State>] {
  const restored = isServer ? undefined : (router.restore(key) as State | undefined)
  const resolvedInitialState =
    restored !== undefined
      ? mergeDefaults
        ? mergeRestoredWithDefaults(initialState, restored)
        : restored
      : initialState

  const [state, setState] = createSignal<State>(resolvedInitialState as Exclude<State, Function>)

  createEffect(
    () => {
      const current = state()
      // Track reactive exclude-key changes triggered imperatively after mount.
      getExcludeKeys?.()
      return current
    },
    (current) => {
      if (isServer) {
        return
      }

      // Read latest excludeKeys in `apply` so chained `.dontRemember(...)` calls
      // during component setup are already reflected on initial persistence.
      const excludeKeys = getExcludeKeys ? untrack(getExcludeKeys) : undefined

      // Unwrap Solid 2.0 store proxies (e.g. `usePage().props.*` or `createStore`)
      // into plain cloneable objects even when `excludeKeys` is omitted, because
      // core `history.replaceState()` only clones `page.props` and throws
      // `DataCloneError` if a live Proxy reaches `rememberedState`.
      if (typeof current === 'object' && current !== null) {
        const serialized = cloneFormData(current)
        if (excludeKeys && excludeKeys.length > 0) {
          excludeKeys.forEach((k) => unset(serialized, k))
        }
        router.remember(serialized, key)
      } else {
        router.remember(current, key)
      }
    },
  )

  return [state, setState]
}
