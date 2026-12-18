import { router, VisitOptions } from '@inertiajs/core'
import { isServer } from '@solidjs/web'
import { createSignal, isHydrating as isSolidHydrating, onSettled, untrack } from 'solid-js'
import { useHydrationContext } from './hydration'

export interface UsePrefetchResult {
  readonly lastUpdatedAt: number | null
  readonly isPrefetching: boolean
  readonly isPrefetched: boolean
  flush: () => void
}

export default function usePrefetch(options: VisitOptions = {}): UsePrefetchResult {
  const hydration = useHydrationContext()
  const isHydrating = !isServer && (isSolidHydrating() || untrack(() => hydration?.hydrated) === false)
  const skipInitialRead = isServer || isHydrating || typeof window === 'undefined'

  const cached = skipInitialRead ? null : router.getCached(window.location.pathname, options)
  const inFlight = skipInitialRead ? null : router.getPrefetching(window.location.pathname, options)

  const [lastUpdatedAt, setLastUpdatedAt] = createSignal<number | null>(cached?.staleTimestamp || null)
  const [isPrefetching, setIsPrefetching] = createSignal(inFlight !== null)
  const [isPrefetched, setIsPrefetched] = createSignal(cached !== null)

  onSettled(() => {
    if (isServer || typeof window === 'undefined') {
      return
    }

    const onPrefetchingListener = router.on('prefetching', (e) => {
      if (e.detail.visit.url.pathname === window.location.pathname) {
        setIsPrefetching(true)
      }
    })

    const onPrefetchedListener = router.on('prefetched', (e) => {
      if (e.detail.visit.url.pathname === window.location.pathname) {
        setIsPrefetching(false)
        setIsPrefetched(true)
        setLastUpdatedAt(e.detail.fetchedAt)
      }
    })

    const latestCached = router.getCached(window.location.pathname, options)
    const latestInFlight = router.getPrefetching(window.location.pathname, options)
    setLastUpdatedAt(latestCached?.staleTimestamp || null)
    setIsPrefetching(latestInFlight !== null)
    setIsPrefetched(latestCached !== null)

    return () => {
      onPrefetchedListener()
      onPrefetchingListener()
    }
  })

  return {
    get lastUpdatedAt() {
      return lastUpdatedAt()
    },
    get isPrefetching() {
      return isPrefetching()
    },
    get isPrefetched() {
      return isPrefetched()
    },
    flush: () => {
      if (!isServer && typeof window !== 'undefined') {
        router.flush(window.location.pathname, options)
      }
    },
  }
}
