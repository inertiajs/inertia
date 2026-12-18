import { useFormContext } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  const form = useFormContext()

  return (
    <Show when={form} fallback={<div>No context</div>}>
      <div>
        <span>Deeply Nested: Form is {form?.isDirty ? 'dirty' : 'clean'}</span>
      </div>
    </Show>
  )
}
