import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActiveVisit, LiveChannel, LiveEventHandler, LiveProp, Page } from '../src/types'
import { listeners, orders, ordersPage, partialData, reports, settle, stubBrowser } from './liveHarness'

const setup = async (liveProps: Record<string, LiveProp>, page: Partial<Page> = {}) => {
  const requests = stubBrowser()

  const { router } = await import('../src/index')
  const { configureLive } = await import('../src/live')
  const { page: currentPage } = await import('../src/page')
  const { trackPropRefresh, untrackPropRefresh } = await import('../src/propRefreshes')

  const handlers = new Map<string, LiveEventHandler>()
  let swaps = 0

  router.init({
    initialPage: ordersPage({
      props: {
        order: { id: 1, total: '1.00' },
        stats: { count: 1 },
        activity: ['created'],
        unrelated: 'untouched',
      },
      liveProps,
      ...page,
    }),
    swapComponent: () => {
      swaps++
      return Promise.resolve()
    },
    resolveComponent: (name) => name,
  })

  configureLive({
    transport: {
      subscribe: (channel, event, handler) => {
        handlers.set(`${channel.name}::${event}`, handler)
        return () => {}
      },
    },
    throttle: 0,
    pauseWhenHidden: false,
  })

  const visit = (only: string[]): ActiveVisit =>
    ({ id: 'refresh', url: new URL('http://localhost/orders'), only, except: [], reset: [] }) as ActiveVisit

  // A form posting to another URL, which may redirect back to this page
  const submit = {
    id: 'submit',
    url: new URL('http://localhost/orders/1/approve'),
    method: 'post',
    async: false,
    only: [],
    except: [],
    reset: [],
  } as unknown as ActiveVisit

  // The initial visit swaps and fetches deferred props of its own accord. Let
  // it finish, so everything counted below belongs to the broadcast.
  await settle()

  swaps = 0
  const initialRequests = requests.splice(0)

  return {
    emit: (channel: LiveChannel, event: string, payload: unknown) =>
      handlers.get(`${channel.name}::${event}`)!(payload),
    settle,
    props: () => currentPage.get().props,
    flash: () => currentPage.get().flash,
    liveProps: () => currentPage.get().liveProps,
    scrollProps: () => currentPage.get().scrollProps,
    writes: () => swaps,
    requests: () => requests,
    reloaded: () => partialData(requests),
    initiallyReloaded: () => partialData(initialRequests),
    startRefreshing: (only: string[]) => trackPropRefresh(visit(only)),
    stopRefreshing: (only: string[]) => untrackPropRefresh(visit(only)),
    startSubmitting: () => trackPropRefresh(submit),
    stopSubmitting: () => untrackPropRefresh(submit),
    navigateTo: (component: string, url: string) => router.push({ component, url, props: { order: 'other page' } }),
    replaceSamePage: () => router.replace({ props: (props) => ({ ...props, unrelated: 'reloaded' }) }),
  }
}

describe('live prop payloads', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('writes a value the broadcast carried instead of reloading the prop', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') })

    live.emit(orders, 'OrderUpdated', {
      order_id: 1,
      __inertia: { props: { order: { id: 1, total: '99.00' } } },
    })

    await live.settle()

    expect(live.props().order).toEqual({ id: 1, total: '99.00' })
    expect(live.requests()).toHaveLength(0)
  })

  it('ignores a key the subscription that delivered it does not feed', async () => {
    const live = await setup({
      order: listeners(orders, 'OrderUpdated'),
      stats: listeners(reports, 'ReportRebuilt'),
    })

    live.emit(orders, 'OrderUpdated', {
      __inertia: {
        props: {
          order: { id: 1, total: '99.00' },
          stats: { count: 500 },
          unrelated: 'overwritten',
        },
      },
    })

    await live.settle()

    expect(live.props().order).toEqual({ id: 1, total: '99.00' })
    expect(live.props().stats).toEqual({ count: 1 })
    expect(live.props().unrelated).toBe('untouched')
  })

  it('discards a value for a prop a request already claims and reloads it instead', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') })

    live.startRefreshing(['order'])

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 1, total: '99.00' } } },
    })

    await live.settle()

    expect(live.props().order).toEqual({ id: 1, total: '1.00' })
    expect(live.requests()).toHaveLength(0)

    live.stopRefreshing(['order'])

    await live.settle()

    expect(live.reloaded()).toEqual(['order'])
  })

  it('waits for a visit to another page before it reloads, since the visit may redirect back here', async () => {
    // `report` is a prop the page never loaded, so the visit must not pull it into the reload
    const live = await setup({
      order: listeners(orders, 'OrderUpdated'),
      report: listeners(orders, 'OrderUpdated'),
    })

    live.startSubmitting()
    live.emit(orders, 'OrderUpdated', { order_id: 1 })

    await live.settle()

    expect(live.requests()).toHaveLength(0)

    live.stopSubmitting()

    await live.settle()

    expect(live.reloaded()).toEqual(['order'])
  })

  it('discards a value that arrives during a visit to another page and reloads the prop after it', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') })

    live.startSubmitting()
    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 1, total: '99.00' } } },
    })

    await live.settle()

    expect(live.props().order).toEqual({ id: 1, total: '1.00' })
    expect(live.requests()).toHaveLength(0)

    live.stopSubmitting()

    await live.settle()

    expect(live.reloaded()).toEqual(['order'])
  })

  it('drops a value it has buffered when a request claims the prop before the write lands', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') })

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 1, total: '99.00' } } },
    })

    live.startRefreshing(['order'])

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 1, total: '150.00' } } },
    })

    await live.settle()

    expect(live.props().order).toEqual({ id: 1, total: '1.00' })
    expect(live.writes()).toBe(0)
    expect(live.requests()).toHaveLength(0)

    live.stopRefreshing(['order'])

    await live.settle()

    expect(live.reloaded()).toEqual(['order'])
  })

  it('does not load deferred props again when a value lands before they arrive', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') }, { deferredProps: { default: ['report'] } })

    // The stubbed request never answers, so the deferred props are still on their way
    expect(live.initiallyReloaded()).toEqual(['report'])

    live.emit(orders, 'OrderUpdated', { __inertia: { props: { order: { id: 1, total: '99.00' } } } })

    await live.settle()

    expect(live.props().order).toEqual({ id: 1, total: '99.00' })
    expect(live.reloaded()).toEqual([])
  })

  it('reloads the props of the subscription the payload left out', async () => {
    const live = await setup({
      order: { listeners: [{ channel: orders, events: ['OrderUpdated'] }] },
      stats: { listeners: [{ channel: orders, events: ['OrderUpdated'] }] },
    })

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 1, total: '99.00' } } },
    })

    await live.settle()

    expect(live.props().order).toEqual({ id: 1, total: '99.00' })
    expect(live.reloaded()).toEqual(['stats'])
  })

  it('writes every path of one event in a single page write', async () => {
    const live = await setup({
      order: { listeners: [{ channel: orders, events: ['OrderUpdated'] }] },
      stats: { listeners: [{ channel: orders, events: ['OrderUpdated'] }] },
      activity: { listeners: [{ channel: orders, events: ['OrderUpdated'] }] },
    })

    live.emit(orders, 'OrderUpdated', {
      __inertia: {
        props: {
          order: { id: 1, total: '99.00' },
          stats: { count: 500 },
          activity: ['created', 'paid'],
        },
      },
    })

    await live.settle()

    expect(live.writes()).toBe(1)
    expect(live.props().order).toEqual({ id: 1, total: '99.00' })
    expect(live.props().stats).toEqual({ count: 500 })
    expect(live.props().activity).toEqual(['created', 'paid'])
  })

  // The manifest, not the payload, decides the order the paths are collected in,
  // so the two orders it can list an overlapping pair in are the cases to cover.
  it('applies an ancestor before its descendant when the manifest lists the ancestor first', async () => {
    const live = await setup({
      order: { listeners: [{ channel: orders, events: ['OrderUpdated'] }] },
      'order.total': { listeners: [{ channel: orders, events: ['OrderUpdated'] }] },
    })

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { 'order.total': '5.00', order: { id: 2, total: '1.00' } } },
    })

    await live.settle()

    expect(live.props().order).toEqual({ id: 2, total: '5.00' })
  })

  it('applies an ancestor before its descendant when the manifest lists the descendant first', async () => {
    const live = await setup({
      'order.total': { listeners: [{ channel: orders, events: ['OrderUpdated'] }] },
      order: { listeners: [{ channel: orders, events: ['OrderUpdated'] }] },
    })

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 2, total: '1.00' }, 'order.total': '5.00' } },
    })

    await live.settle()

    expect(live.props().order).toEqual({ id: 2, total: '5.00' })
  })

  it('reloads on an event that carries no envelope, even when it names a live prop', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') })

    live.emit(orders, 'OrderUpdated', { order: { id: 9, total: '9.00' } })

    await live.settle()

    expect(live.props().order).toEqual({ id: 1, total: '1.00' })
    expect(live.writes()).toBe(0)
    expect(live.reloaded()).toEqual(['order'])
  })

  it('leaves the flash of the page it writes to alone', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') }, {
      flash: { message: 'Order saved' },
    } as Partial<Page>)

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 1, total: '99.00' } } },
    })

    await live.settle()

    expect(live.flash()).toEqual({ message: 'Order saved' })
  })

  it('drops a value it has not written yet when the page it arrived on is gone', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') })

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 1, total: '99.00' } } },
    })

    // Inside the collect window, so the value is still buffered
    live.navigateTo('Other', '/other')

    await live.settle()

    expect(live.props().order).toBe('other page')
  })

  it('keeps a buffered value when the page object is replaced but the page is the same', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') })

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 1, total: '99.00' } } },
    })

    // A partial reload replaces the whole page object, which must not read as
    // a page swap or every reload landing mid-window would eat a value
    live.replaceSamePage()

    await live.settle()

    expect(live.props().order).toEqual({ id: 1, total: '99.00' })
    expect(live.props().unrelated).toBe('reloaded')
  })

  it('keeps the manifest and the rest of the page metadata, so subscriptions survive', async () => {
    const live = await setup({ order: listeners(orders, 'OrderUpdated') }, {
      scrollProps: { activity: { pageName: 'page' } },
      mergeProps: ['activity'],
    } as unknown as Partial<Page>)

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { order: { id: 1, total: '99.00' } } },
    })

    await live.settle()

    expect(live.liveProps()).toEqual({ order: listeners(orders, 'OrderUpdated') })
    expect(live.scrollProps()).toEqual({ activity: { pageName: 'page' } })
    expect(live.props().order).toEqual({ id: 1, total: '99.00' })
  })
})

describe('live props the page has not loaded', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('leaves a prop the page never loaded out of the reload', async () => {
    const live = await setup({
      order: listeners(orders, 'OrderUpdated'),
      report: listeners(orders, 'OrderUpdated'),
    })

    live.emit(orders, 'OrderUpdated', null)

    await live.settle()

    expect(live.reloaded()).toEqual(['order'])
  })

  it('does not write a value the broadcast carried for a prop the page never loaded', async () => {
    const live = await setup({ report: listeners(orders, 'OrderUpdated') })

    live.emit(orders, 'OrderUpdated', {
      __inertia: { props: { report: { total: 5 } } },
    })

    await live.settle()

    expect(live.props().report).toBeUndefined()
    expect(live.writes()).toBe(0)
    expect(live.requests()).toHaveLength(0)
  })

  it('still refreshes a prop a request is fetching, since that response may predate the event', async () => {
    const live = await setup({ report: listeners(orders, 'OrderUpdated') })

    live.startRefreshing(['report'])

    live.emit(orders, 'OrderUpdated', null)

    await live.settle()

    expect(live.requests()).toHaveLength(0)

    live.stopRefreshing(['report'])

    await live.settle()

    expect(live.reloaded()).toEqual(['report'])
  })

  it('refreshes a nested prop once its parent holds it', async () => {
    const live = await setup({ 'order.total': listeners(orders, 'OrderUpdated') })

    live.emit(orders, 'OrderUpdated', null)

    await live.settle()

    expect(live.reloaded()).toEqual(['order.total'])
  })
})
