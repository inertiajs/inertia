import { Link, usePage } from '@inertiajs/solid'
import { createEffect } from 'solid-js'
import FnSiteLayout from '@/Layouts/FnSiteLayout'

const PageA = () => {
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
      <span class="text">Simple Persistent Layout - Page A</span>
      <Link href="/persistent-layouts/function-declaration/simple/page-b">Page B</Link>
    </div>
  )
}

PageA.layout = FnSiteLayout

export default PageA
