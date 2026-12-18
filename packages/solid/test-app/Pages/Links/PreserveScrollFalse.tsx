import type { Page } from '@inertiajs/core'
import { Link, type LayoutFunction } from '@inertiajs/solid'
import WithoutScrollRegion from '@/Layouts/WithoutScrollRegion'

const PreserveScrollFalse = (props: { foo?: string }) => {
  const preserveCallback = (page: Page) => {
    console.log(JSON.stringify(page))
    return true
  }

  const preserveCallbackFalse = (page: Page) => {
    console.log(JSON.stringify(page))
    return false
  }

  return (
    <div style={{ height: '800px', width: '600px' }}>
      <span class="text">This is the links page that demonstrates scroll preservation without scroll regions</span>
      <span class="foo">Foo is now {props.foo ?? 'default'}</span>

      <Link href="/links/preserve-scroll-false-page-two" preserveScroll data={{ foo: 'baz' }} class="preserve">
        Preserve Scroll
      </Link>
      <Link href="/links/preserve-scroll-false-page-two" data={{ foo: 'bar' }} class="reset">
        Reset Scroll
      </Link>

      <Link
        href="/links/preserve-scroll-false-page-two"
        preserveScroll={preserveCallback}
        data={{ foo: 'baz' }}
        class="preserve-callback"
      >
        Preserve Scroll (Callback)
      </Link>
      <Link
        href="/links/preserve-scroll-false-page-two"
        preserveScroll={preserveCallbackFalse}
        data={{ foo: 'foo' }}
        class="reset-callback"
      >
        Reset Scroll (Callback)
      </Link>

      <a href="/non-inertia" class="off-site">
        Off-site link
      </a>
    </div>
  )
}

PreserveScrollFalse.layout = ((page) => <WithoutScrollRegion>{page()}</WithoutScrollRegion>) as LayoutFunction

export default PreserveScrollFalse
