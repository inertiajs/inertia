import { useFormContext } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  const form = useFormContext()

  return (
    <Show when={form === undefined} fallback={<div>Unexpectedly has form context</div>}>
      <div>Correctly returns undefined when used outside a Form component</div>
    </Show>
  )
}
