import { Link, usePage } from '@inertiajs/solid'
import { createEffect } from 'solid-js'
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
      <span class="text">Simple Persistent Layout - Page B</span>
      <Link href="/persistent-layouts/array-arrow/simple/page-a">Page A</Link>
    </div>
  )
}

PageB.layout = [SiteLayout]

export default PageB
