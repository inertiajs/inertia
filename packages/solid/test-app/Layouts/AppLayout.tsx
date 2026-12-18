import { type JSX } from '@solidjs/web'
import { createUniqueId, Show } from 'solid-js'

export default function AppLayout(props: {
  title?: string
  showSidebar?: boolean
  theme?: string
  formatTitle?: (name: string) => string
  children?: JSX.Element
}) {
  const layoutId = createUniqueId()
  if (typeof window !== 'undefined') {
    window._inertia_app_layout_id = layoutId
  }

  return (
    <div data-theme={props.theme ?? 'light'} class="app-layout">
      <header>
        <h1 class="app-title">{props.formatTitle ? props.formatTitle('User') : (props.title ?? 'Default Title')}</h1>
      </header>
      <div class="app-content">
        <Show when={props.showSidebar ?? true}>
          <aside class="sidebar">
            <span>Sidebar</span>
          </aside>
        </Show>
        <main>{props.children}</main>
      </div>
    </div>
  )
}
