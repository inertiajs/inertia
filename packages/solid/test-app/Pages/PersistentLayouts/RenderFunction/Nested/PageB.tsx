import { Link, type LayoutRenderFunction } from '@inertiajs/solid'
import NestedLayout from '@/Layouts/NestedLayout'
import SiteLayout from '@/Layouts/SiteLayout'

const PageB = () => {
  return (
    <div>
      <span class="text">Nested Persistent Layout - Page B</span>
      <Link href="/persistent-layouts/render-function/nested/page-a">Page A</Link>
    </div>
  )
}

PageB.layout = ((h, page) => h(SiteLayout, [h(NestedLayout, [page])])) as LayoutRenderFunction

export default PageB
