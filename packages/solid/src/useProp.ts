import { propRefreshes } from '@inertiajs/core'
import { isServer } from '@solidjs/web'
import { get } from 'es-toolkit/compat'
import { createMemo, createSignal, isHydrating as isSolidHydrating, onSettled, untrack } from 'solid-js'
import { useHydrationContext } from './hydration'
import usePage from './usePage'

export interface InertiaProp<T> {
  readonly value: T | undefined
  readonly loading: boolean
  readonly loaded: boolean
}

export default function useProp<T = unknown>(name: string): InertiaProp<T> {
  const page = usePage()
  const hydration = useHydrationContext()

  // The server renders nothing as loading, so hydration matches it before catching up on settle.
  const isHydrating = !isServer && (isSolidHydrating() || untrack(() => hydration?.hydrated) === false)
  const [loading, setLoading] = createSignal(isServer || isHydrating ? false : propRefreshes.isRefreshing(name))

  const value = createMemo(() => get(page.props, name) as T | undefined)

  const sync = () => {
    setLoading(propRefreshes.isRefreshing(name))
  }

  onSettled(() => {
    if (isServer) {
      return
    }

    const unsubscribe = propRefreshes.onChange(sync)
    sync()
    return unsubscribe
  })

  return {
    get value() {
      return value()
    },
    get loading() {
      return loading()
    },
    get loaded() {
      return value() !== undefined
    },
  }
}
