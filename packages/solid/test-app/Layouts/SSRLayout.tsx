import type { JSX } from '@solidjs/web'

export default function SSRLayout(props: { title?: string; children?: JSX.Element }) {
  return (
    <div class="ssr-layout">
      <h1 data-testid="layout-title">{props.title ?? 'Default Title'}</h1>
      {props.children}
    </div>
  )
}
