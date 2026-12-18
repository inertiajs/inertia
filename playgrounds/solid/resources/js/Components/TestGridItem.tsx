import type { JSX } from '@solidjs/web'
import { Show } from 'solid-js'

const TestGridItem = (props: { children?: JSX.Element; title?: string }) => {
  return (
    <div class="rounded-sm border border-gray-300 p-4 text-sm text-gray-500">
      <Show when={props.title}>
        <div class="mb-2 font-bold">{props.title}</div>
      </Show>
      {props.children}
    </div>
  )
}

export default TestGridItem
