import { Link, type LayoutRenderFunction } from '@inertiajs/solid'
import SiteLayout from '@/Layouts/SiteLayout'

const PageA = () => {
  return (
    <div>
      <span class="text">Simple Persistent Layout - Page A</span>
      <Link href="/persistent-layouts/render-function/simple/page-b">Page B</Link>
    </div>
  )
}

PageA.layout = ((h, page) => h(SiteLayout, [page])) as LayoutRenderFunction

export default PageA
