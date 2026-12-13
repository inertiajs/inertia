import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { visitRefreshesProp } from '../src/partialReload'
import {
  clearPendingDeferredProps,
  propRefreshes,
  setPendingDeferredProps,
  trackPropRefresh,
  untrackPropRefresh,
} from '../src/propRefreshes'
import type { ActiveVisit } from '../src/types'
import { ordersPage, settle, stubBrowser } from './liveHarness'

const filter = (only: string[] = [], except: string[] = [], reset: string[] = []) => ({ only, except, reset })

const makeVisit = (overrides: Partial<ActiveVisit> = {}): ActiveVisit =>
  ({
    id: 'visit-1',
    url: new URL('http://localhost/users'),
    only: [],
    except: [],
    reset: [],
    prefetch: false,
    ...overrides,
  }) as ActiveVisit

describe('visitRefreshesProp', () => {
  it('refreshes every prop when the visit has no filters', () => {
    expect(visitRefreshesProp(filter(), 'users')).toBe(true)
    expect(visitRefreshesProp(filter(), 'users.data.0.name')).toBe(true)
  })

  it('matches the requested paths and their descendants', () => {
    expect(visitRefreshesProp(filter(['users']), 'users')).toBe(true)
    expect(visitRefreshesProp(filter(['users']), 'users.data')).toBe(true)
    expect(visitRefreshesProp(filter(['users']), 'stats')).toBe(false)
    expect(visitRefreshesProp(filter(['users']), 'usersCount')).toBe(false)
  })

  it('matches ancestors of the requested paths, since part of them is refreshed', () => {
    expect(visitRefreshesProp(filter(['user.name']), 'user')).toBe(true)
    expect(visitRefreshesProp(filter(['user.name']), 'user.name')).toBe(true)
    expect(visitRefreshesProp(filter(['user.name']), 'user.email')).toBe(false)
  })

  it('treats reset paths as requested, since they are sent as partial data', () => {
    expect(visitRefreshesProp(filter([], [], ['users']), 'users')).toBe(true)
    expect(visitRefreshesProp(filter([], [], ['users']), 'stats')).toBe(false)
    expect(visitRefreshesProp(filter(['stats'], [], ['users']), 'users')).toBe(true)
    expect(visitRefreshesProp(filter(['stats'], [], ['users']), 'stats')).toBe(true)
  })

  it('excludes the excepted paths and their descendants', () => {
    expect(visitRefreshesProp(filter([], ['users']), 'users')).toBe(false)
    expect(visitRefreshesProp(filter([], ['users']), 'users.data')).toBe(false)
    expect(visitRefreshesProp(filter([], ['users']), 'stats')).toBe(true)
    expect(visitRefreshesProp(filter([], ['user.email']), 'user')).toBe(true)
    expect(visitRefreshesProp(filter([], ['user.email']), 'user.email')).toBe(false)
  })
})

describe('propRefreshes', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { location: new URL('http://localhost/users') })
  })

  afterEach(() => {
    clearPendingDeferredProps()
    untrackPropRefresh(makeVisit({ id: 'visit-1' }))
    untrackPropRefresh(makeVisit({ id: 'visit-2' }))
    vi.unstubAllGlobals()
  })

  it('tracks the props of in-flight requests', () => {
    expect(propRefreshes.isRefreshing('users')).toBe(false)

    trackPropRefresh(makeVisit({ only: ['users'] }))

    expect(propRefreshes.isRefreshing('users')).toBe(true)
    expect(propRefreshes.isRefreshing('stats')).toBe(false)

    untrackPropRefresh(makeVisit({ only: ['users'] }))

    expect(propRefreshes.isRefreshing('users')).toBe(false)
  })

  it('keeps a prop refreshing until every request claiming it has finished', () => {
    trackPropRefresh(makeVisit({ id: 'visit-1', only: ['users'] }))
    trackPropRefresh(makeVisit({ id: 'visit-2', only: ['users', 'stats'] }))

    untrackPropRefresh(makeVisit({ id: 'visit-1' }))

    expect(propRefreshes.isRefreshing('users')).toBe(true)

    untrackPropRefresh(makeVisit({ id: 'visit-2' }))

    expect(propRefreshes.isRefreshing('users')).toBe(false)
  })

  it('ignores prefetches and async requests aimed at another page', () => {
    trackPropRefresh(makeVisit({ id: 'visit-1', prefetch: true }))
    trackPropRefresh(makeVisit({ id: 'visit-2', url: new URL('http://localhost/organizations'), async: true }))

    expect(propRefreshes.isRefreshing('users')).toBe(false)
    expect(propRefreshes.isNavigating()).toBe(false)
  })

  it('counts a visit to another page as navigating until it finishes, since it may redirect back', () => {
    const listener = vi.fn()
    const unsubscribe = propRefreshes.onChange(listener)
    const submit = makeVisit({ url: new URL('http://localhost/users/1/approve'), method: 'post', async: false })

    trackPropRefresh(submit)

    expect(propRefreshes.isNavigating()).toBe(true)
    // The page it lands on is not known yet, so no single prop counts as refreshing
    expect(propRefreshes.isRefreshing('users')).toBe(false)

    untrackPropRefresh(submit)

    expect(propRefreshes.isNavigating()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)

    unsubscribe()
  })

  it('ignores a request it never tracked, so untracking twice is safe', () => {
    const listener = vi.fn()
    const unsubscribe = propRefreshes.onChange(listener)

    untrackPropRefresh(makeVisit())

    expect(listener).not.toHaveBeenCalled()

    trackPropRefresh(makeVisit())
    untrackPropRefresh(makeVisit())
    untrackPropRefresh(makeVisit())

    expect(listener).toHaveBeenCalledTimes(2)
    expect(propRefreshes.isRefreshing('users')).toBe(false)

    unsubscribe()
  })

  it('notifies listeners when the tracked state changes', () => {
    const listener = vi.fn()
    const unsubscribe = propRefreshes.onChange(listener)

    trackPropRefresh(makeVisit())
    untrackPropRefresh(makeVisit())

    expect(listener).toHaveBeenCalledTimes(2)

    unsubscribe()
    trackPropRefresh(makeVisit())

    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('counts deferred props still missing from the page as refreshing until their requests start', () => {
    setPendingDeferredProps({ users: ['John'] }, { default: ['users', 'stats'], other: ['user.name'] })

    expect(propRefreshes.isRefreshing('users')).toBe(false)
    expect(propRefreshes.isRefreshing('stats')).toBe(true)
    expect(propRefreshes.isRefreshing('user')).toBe(true)

    trackPropRefresh(makeVisit({ only: ['stats'] }))
    clearPendingDeferredProps()

    expect(propRefreshes.isRefreshing('stats')).toBe(true)
    expect(propRefreshes.isRefreshing('user')).toBe(false)

    untrackPropRefresh(makeVisit())

    expect(propRefreshes.isRefreshing('stats')).toBe(false)
  })

  it('forgets pending deferred props once a page that loads none takes over', () => {
    setPendingDeferredProps({}, { default: ['stats'] })
    setPendingDeferredProps({}, undefined)

    expect(propRefreshes.isRefreshing('stats')).toBe(false)
  })
})

describe('pending deferred props', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('stops counting deferred props as refreshing when a before listener cancels their request', async () => {
    const requests = stubBrowser()

    vi.stubGlobal('document', {
      ...document,
      dispatchEvent: (event: Event) => event.type !== 'inertia:before',
    })

    const { router } = await import('../src/index')
    const { propRefreshes } = await import('../src/propRefreshes')

    router.init({
      initialPage: ordersPage({ deferredProps: { default: ['report'] } }),
      swapComponent: () => Promise.resolve(),
      resolveComponent: (name) => name,
    })

    expect(propRefreshes.isRefreshing('report')).toBe(true)

    await settle()

    expect(requests).toHaveLength(0)
    expect(propRefreshes.isRefreshing('report')).toBe(false)
  })
})
