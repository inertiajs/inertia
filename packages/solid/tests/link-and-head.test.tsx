import { Page, router } from '@inertiajs/core'
import { render } from '@solidjs/web'
import { createSignal, flush } from 'solid-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App, Head, Link } from '../src'
import { __resetRouterStateForTests } from '../src/App'

function makePage(overrides: Partial<Page> = {}): Page {
  return {
    component: 'Home',
    props: { errors: {} },
    url: '/',
    version: '1',
    clearHistory: false,
    encryptHistory: false,
    rescuedProps: [],
    flash: {},
    rememberedState: {},
    ...overrides,
  }
}

describe('Link and Head components', () => {
  let container: HTMLDivElement
  let dispose: (() => void) | undefined

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    document.title = ''
    document.head.querySelectorAll('[data-inertia]').forEach((el) => el.remove())
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    __resetRouterStateForTests()
    container.remove()
    vi.restoreAllMocks()
  })

  it('Link intercepts click and triggers router.visit with merged options', () => {
    const visitSpy = vi.spyOn(router, 'visit').mockImplementation(() => {})

    dispose = render(
      () => (
        <Link href="/users" data={{ page: 2 }} headers={{ 'X-Custom': '1' }} preserveScroll>
          Users
        </Link>
      ),
      container,
    )

    const anchor = container.querySelector('a')!
    expect(anchor).toBeTruthy()
    expect(anchor.getAttribute('href')).toBe('/users?page=2')

    anchor.click()

    expect(visitSpy).toHaveBeenCalledTimes(1)
    expect(visitSpy.mock.calls[0][0]).toBe('/users?page=2')
    expect(visitSpy.mock.calls[0][1]).toMatchObject({
      method: 'get',
      headers: { 'X-Custom': '1' },
      preserveScroll: true,
    })
  })

  it('Link renders as button for non-GET methods when as="button"', () => {
    const visitSpy = vi.spyOn(router, 'visit').mockImplementation(() => {})

    dispose = render(
      () => (
        <Link href="/logout" method="post" as="button" data={{ all: true }}>
          Logout
        </Link>
      ),
      container,
    )

    const button = container.querySelector('button')!
    expect(button).toBeTruthy()
    expect(button.getAttribute('type')).toBe('button')

    button.click()

    expect(visitSpy).toHaveBeenCalledTimes(1)
    expect(visitSpy.mock.calls[0][0]).toBe('/logout')
    expect(visitSpy.mock.calls[0][1]).toMatchObject({
      method: 'post',
      data: { all: true },
    })
  })

  it('Head updates document.title and meta tags reactively', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const [pageTitle, setPageTitle] = createSignal('Dashboard')

    function PageWithHead() {
      return (
        <>
          <Head title={pageTitle()}>
            <meta name="description" content="Initial description" />
          </Head>
          <div>Content</div>
        </>
      )
    }

    dispose = render(
      () => (
        <App
          initialPage={makePage()}
          initialComponent={PageWithHead}
          resolveComponent={() => PageWithHead}
          titleCallback={(t) => `${t} - Solid App`}
        />
      ),
      container,
    )

    flush()
    await new Promise((r) => setTimeout(r, 20))
    expect(document.title).toBe('Dashboard - Solid App')

    const meta = document.head.querySelector('meta[name="description"]')
    expect(meta?.getAttribute('content')).toBe('Initial description')

    setPageTitle('Settings')
    flush()
    await new Promise((r) => setTimeout(r, 20))
    expect(document.title).toBe('Settings - Solid App')
  })

  it('Link invokes Solid bound event handler tuples and handleEvent listeners', () => {
    const visitSpy = vi.spyOn(router, 'visit').mockImplementation(() => {})
    const clicked: Array<[string, string]> = []
    const hovered: Array<[number, string]> = []
    const handleEventSpy = vi.fn()

    dispose = render(
      () => (
        <Link
          href="/tuple-test"
          onClick={[(tag: string, e: MouseEvent) => clicked.push([tag, e.type]), 'cta']}
          onMouseEnter={[(id: number, e: MouseEvent) => hovered.push([id, e.type]), 42]}
          onMouseLeave={{ handleEvent: handleEventSpy } as any}
        >
          Tuple Link
        </Link>
      ),
      container,
    )

    const anchor = container.querySelector('a')!
    anchor.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }))
    anchor.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }))
    anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))

    expect(hovered).toEqual([[42, 'mouseenter']])
    expect(handleEventSpy).toHaveBeenCalledTimes(1)
    expect(clicked).toEqual([['cta', 'click']])
    expect(visitSpy).toHaveBeenCalledTimes(1)
  })
})
