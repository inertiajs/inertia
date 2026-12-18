import { usePage } from '@inertiajs/solid'
import type { JSX } from '@solidjs/web'
import { createEffect, createUniqueId } from 'solid-js'

export default (props: { children?: JSX.Element }) => {
  const createdAt = Date.now()
  const page = usePage()

  if (typeof window !== 'undefined') {
    window._inertia_nested_layout_id = createUniqueId()
  }

  createEffect(
    () => page.props,
    (pageProps) => {
      if (typeof window !== 'undefined') {
        window._inertia_nested_layout_props = pageProps
      }
    },
  )

  return (
    <div>
      <span>Nested Layout</span>
      <span>{createdAt}</span>
      <div>{props.children}</div>
    </div>
  )
}
