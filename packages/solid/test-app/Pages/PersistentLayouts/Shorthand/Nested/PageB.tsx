import { Link, usePage } from '@inertiajs/solid'
import { createEffect } from 'solid-js'
import NestedLayout from '@/Layouts/NestedLayout'
import SiteLayout from '@/Layouts/SiteLayout'

const PageB = () => {
  const page = usePage()

  createEffect(
    () => page.props,
    (p) => {
      if (typeof window !== 'undefined') {
        window._inertia_page_props = p
      }
    },
  )

  return (
    <div>
      <span class="text">Nested Persistent Layout - Page B</span>
      <Link href="/persistent-layouts/shorthand/nested/page-a">Page A</Link>
    </div>
  )
}

PageB.layout = [SiteLayout, NestedLayout]

export default PageB
