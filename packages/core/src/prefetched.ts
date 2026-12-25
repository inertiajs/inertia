import { cloneDeep } from 'es-toolkit'
import { get } from 'es-toolkit/compat'
import { HttpCancelledError } from './httpErrors'
import { objectsAreEqual } from './objectUtils'
import { page as currentPage } from './page'
import { trackPropRefresh, untrackPropRefresh } from './propRefreshes'
import { Response } from './response'
import { timeToMs } from './time'
import {
  ActiveVisit,
  CacheForOption,
  InFlightPrefetch,
  InternalActiveVisit,
  Page,
  PrefetchedResponse,
  PrefetchOptions,
  PrefetchRemovalTimer,
} from './types'

const MAX_TIMEOUT_DELAY = 2_147_483_647

class PrefetchedRequests {
  protected cached: PrefetchedResponse[] = []
  protected inFlightRequests: InFlightPrefetch[] = []
  protected removalTimers: PrefetchRemovalTimer[] = []
  protected currentUse: {
    id: string
    async: boolean
    params: InternalActiveVisit
    response: Response | null
  } | null = null

  public add(
    params: ActiveVisit,
    sendFunc: (params: InternalActiveVisit) => void,
    { cacheFor, cacheTags }: PrefetchOptions,
  ) {
    const inFlight = this.findInFlight(params)

    if (inFlight) {
      return Promise.resolve()
    }

    const existing = this.findCached(params)

    if (!params.fresh && existing && existing.staleTimestamp > Date.now()) {
      return Promise.resolve()
    }

    const [stale, prefetchExpiresIn] = this.extractStaleValues(cacheFor)
    let cancelled = false

    const promise = new Promise<Response>((resolve, reject) => {
      sendFunc({
        ...params,
        onCancel: () => {
          cancelled = true
          this.remove(params)
          this.removeFromInFlight(params.id)
          params.onCancel()
          reject(new HttpCancelledError())
        },
        onError: (error) => {
          this.remove(params)
          params.onError(error)
          reject(error)
        },
        onPrefetching(visitParams) {
          params.onPrefetching(visitParams)
        },
        onPrefetched(response, visit) {
          params.onPrefetched(response, visit)
        },
        onPrefetchResponse(response) {
          resolve(response)
        },
        onPrefetchError: (error) => {
          this.removeFromInFlight(params.id)
          reject(error)
        },
      })
    }).then((response) => {
      if (!this.isInFlight(params.id)) {
        return response
      }

      this.remove(params)

      const pageResponse = response.getPageResponse()

      currentPage.mergeOncePropsIntoResponse(pageResponse)

      this.cached.push({
        params: { ...params },
        staleTimestamp: Date.now() + stale,
        expiresAt: Date.now() + prefetchExpiresIn,
        response: promise,
        singleUse: prefetchExpiresIn === 0,
        timestamp: Date.now(),
        inFlight: false,
        tags: Array.isArray(cacheTags) ? cacheTags : [cacheTags],
      })

      const oncePropExpiresIn = this.getShortestOncePropTtl(pageResponse)
      this.scheduleForRemoval(
        params,
        oncePropExpiresIn ? Math.min(prefetchExpiresIn, oncePropExpiresIn) : prefetchExpiresIn,
      )
      this.removeFromInFlight(params.id)

      response.handlePrefetch()

      return response
    })

    if (!cancelled) {
      this.inFlightRequests.push({
        params: { ...params },
        response: promise,
        staleTimestamp: null,
        inFlight: true,
      })
    }

    return promise.catch((error) => {
      this.removeFromInFlight(params.id)

      if (!(error instanceof HttpCancelledError)) {
        throw error
      }
    })
  }

  public removeAll(): void {
    this.cached = []
    this.inFlightRequests = []
    this.removalTimers.forEach((removalTimer) => {
      clearTimeout(removalTimer.timer)
    })
    this.removalTimers = []
  }

  public removeByTags(tags: string[]): void {
    this.cached = this.cached.filter((prefetched) => {
      return !prefetched.tags.some((tag) => tags.includes(tag))
    })
  }

  public remove(params: ActiveVisit): void {
    this.cached = this.cached.filter((prefetched) => {
      return !this.paramsAreEqual(prefetched.params, params)
    })

    this.clearTimer(params)
  }

  protected isInFlight(visitId: string): boolean {
    return this.inFlightRequests.some((prefetching) => prefetching.params.id === visitId)
  }

  protected removeFromInFlight(visitId: string): void {
    this.inFlightRequests = this.inFlightRequests.filter((prefetching) => {
      return prefetching.params.id !== visitId
    })
  }

  protected extractStaleValues(cacheFor: PrefetchOptions['cacheFor']): [number, number] {
    const [stale, expires] = this.cacheForToStaleAndExpires(cacheFor)

    return [timeToMs(stale), timeToMs(expires)]
  }

  protected cacheForToStaleAndExpires(cacheFor: PrefetchOptions['cacheFor']): [CacheForOption, CacheForOption] {
    if (!Array.isArray(cacheFor)) {
      return [cacheFor, cacheFor]
    }

    switch (cacheFor.length) {
      case 0:
        return [0, 0]
      case 1:
        return [cacheFor[0], cacheFor[0]]
      default:
        return [cacheFor[0], cacheFor[1]]
    }
  }

  protected clearTimer(params: ActiveVisit) {
    const timer = this.removalTimers.find((removalTimer) => {
      return this.paramsAreEqual(removalTimer.params, params)
    })

    if (timer) {
      clearTimeout(timer.timer)
      this.removalTimers = this.removalTimers.filter((removalTimer) => removalTimer !== timer)
    }
  }

  protected scheduleForRemoval(params: ActiveVisit, expiresIn: number) {
    if (typeof window === 'undefined') {
      return
    }

    this.clearTimer(params)

    if (expiresIn > 0) {
      // Browsers fire a timer at once when its delay is above the max
      // 32-bit value (~24.8 days), so long delays are split into steps
      const delay = Math.min(expiresIn, MAX_TIMEOUT_DELAY)
      const timer = window.setTimeout(() => {
        if (expiresIn > delay) {
          this.scheduleForRemoval(params, expiresIn - delay)
        } else {
          this.remove(params)
        }
      }, delay)

      this.removalTimers.push({
        params,
        timer,
      })
    }
  }

  public get(params: ActiveVisit): InFlightPrefetch | PrefetchedResponse | null {
    return this.findCached(params) || this.findInFlight(params)
  }

  public use(prefetched: PrefetchedResponse | InFlightPrefetch, params: ActiveVisit) {
    const id = `${params.url.pathname}-${Date.now()}-${Math.random().toString(36).substring(7)}`

    const consumedParams: InternalActiveVisit = {
      ...params,
      cached: true,
    }

    this.currentUse = { id, async: params.async, params: consumedParams, response: null }

    // A visit waiting on a prefetch is waiting on a request all the same, so it
    // claims the props it refreshes until it is done
    trackPropRefresh(consumedParams)

    return prefetched.response
      .then(
        (response) => {
          if (this.currentUse?.id !== id) {
            // They've since gone on to `use` a different request,
            // so we should ignore this one
            return
          }

          response.mergeParams({ ...consumedParams, onPrefetched: () => {} })

          // If this was a one-time cache, remove it
          // (generally a prefetch="click" request with no specified cache value)
          this.removeSingleUseItems(params)

          this.currentUse.response = response

          return response.handle().finally(() => {
            if (this.currentUse?.id === id) {
              this.currentUse = null
            }
          })
        },
        (error) => {
          if (!(error instanceof HttpCancelledError)) {
            throw error
          }

          if (this.currentUse?.id === id) {
            this.currentUse = null
          }

          this.cancelUse(consumedParams)
        },
      )
      .finally(() => untrackPropRefresh(consumedParams))
  }

  /**
   * A cached response isn't part of a request stream, so the router interrupts it here, like an in-flight
   * request of the stream its visit belongs to. One that's still waiting for its prefetch is cancelled.
   */
  public interruptInFlight({ async }: { async: boolean }): void {
    const use = this.currentUse

    if (use?.async !== async) {
      return
    }

    this.currentUse = null

    if (use.response) {
      use.response.interrupt()
    } else {
      this.cancelUse(use.params)
    }
  }

  /**
   * Both the router and a cancelled prefetch can cancel a visit that's waiting for it, but it only finishes once.
   */
  protected cancelUse(params: InternalActiveVisit): void {
    if (params.cancelled) {
      return
    }

    params.cancelled = true
    untrackPropRefresh(params)
    params.onCancel()
    params.onFinish(params)
  }

  protected removeSingleUseItems(params: ActiveVisit) {
    this.cached = this.cached.filter((prefetched) => {
      if (!this.paramsAreEqual(prefetched.params, params)) {
        return true
      }

      return !prefetched.singleUse
    })
  }

  public findCached(params: ActiveVisit): PrefetchedResponse | null {
    return (
      this.cached.find((prefetched) => {
        return this.paramsAreEqual(prefetched.params, params)
      }) || null
    )
  }

  public findInFlight(params: ActiveVisit): InFlightPrefetch | null {
    return (
      this.inFlightRequests.find((prefetched) => {
        return this.paramsAreEqual(prefetched.params, params)
      }) || null
    )
  }

  protected withoutPurposePrefetchHeader(params: ActiveVisit): ActiveVisit {
    const newParams = cloneDeep(params)
    if (newParams.headers['Purpose'] === 'prefetch') {
      delete newParams.headers['Purpose']
    }
    return newParams
  }

  protected paramsAreEqual(params1: ActiveVisit, params2: ActiveVisit): boolean {
    return objectsAreEqual<ActiveVisit>(
      this.withoutPurposePrefetchHeader(params1),
      this.withoutPurposePrefetchHeader(params2),
      [
        'id',
        'showProgress',
        'replace',
        'prefetch',
        'preserveScroll',
        'preserveState',
        'preserveFragment',
        'onBefore',
        'onBeforeUpdate',
        'onStart',
        'onProgress',
        'onFinish',
        'onCancel',
        'onSuccess',
        'onError',
        'onHttpException',
        'onNetworkError',
        'onFlash',
        'onPrefetched',
        'onCancelToken',
        'onPrefetching',
        'async',
        'viewTransition',
        'optimistic',
        'component',
        'pageProps',
        'cached',
      ],
    )
  }

  public updateCachedOncePropsFromCurrentPage(): void {
    this.cached.forEach((prefetched) => {
      prefetched.response.then((response) => {
        const pageResponse = response.getPageResponse()

        currentPage.mergeOncePropsIntoResponse(pageResponse, { force: true })

        for (const [group, deferredProps] of Object.entries(pageResponse.deferredProps ?? {})) {
          const remaining = deferredProps.filter((prop) => get(pageResponse.props, prop) === undefined)

          if (remaining.length > 0) {
            pageResponse.deferredProps![group] = remaining
          } else {
            delete pageResponse.deferredProps![group]
          }
        }

        const oncePropExpiresIn = this.getShortestOncePropTtl(pageResponse)

        if (oncePropExpiresIn === null) {
          return
        }

        const prefetchExpiresIn = prefetched.expiresAt - Date.now()
        const expiresIn = Math.min(prefetchExpiresIn, oncePropExpiresIn)

        if (expiresIn > 0) {
          this.scheduleForRemoval(prefetched.params, expiresIn)
        } else {
          this.remove(prefetched.params)
        }
      })
    })
  }

  protected getShortestOncePropTtl(page: Page): number | null {
    const expiryTimestamps = Object.values(page.onceProps ?? {})
      .map((onceProp) => onceProp.expiresAt)
      .filter((expiresAt): expiresAt is number => !!expiresAt)

    if (expiryTimestamps.length === 0) {
      return null
    }

    return Math.min(...expiryTimestamps) - Date.now()
  }
}

export const prefetchedRequests = new PrefetchedRequests()
