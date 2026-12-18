import type { JSX } from '@solidjs/web'
import Prefetch from '@/Layouts/Prefetch'

const Page = (props: { pageNumber: string; lastLoaded: number }) => {
  return (
    <div>
      <div>This is page {props.pageNumber}</div>
      <div>
        Last loaded at <span id="last-loaded">{props.lastLoaded}</span>
      </div>
    </div>
  )
}

Page.layout = (page: () => JSX.Element) => <Prefetch>{page()}</Prefetch>

export default Page
