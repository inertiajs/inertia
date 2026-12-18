import type { JSX } from '@solidjs/web'
import { createUniqueId } from 'solid-js'

export default function ContentLayout(props: { padding?: string; maxWidth?: string; children?: JSX.Element }) {
  const layoutId = createUniqueId()
  if (typeof window !== 'undefined') {
    window._inertia_content_layout_id = layoutId
  }

  return (
    <div class="content-layout" data-padding={props.padding ?? 'md'} data-max-width={props.maxWidth ?? 'lg'}>
      <div class="content-wrapper">{props.children}</div>
    </div>
  )
}
