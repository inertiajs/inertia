import { useFormContext } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default (props: { formId?: string }) => {
  const form = useFormContext()

  return (
    <>
      <Show when={form} fallback={<div>No form context available</div>}>
        <div>
          <span>Child: Form is {form?.isDirty ? 'dirty' : 'clean'}</span>
          <Show when={form?.hasErrors}>
            <span> | Child: Form has errors</span>
          </Show>
          <Show when={form?.processing}>
            <span> | Child: Form is processing</span>
          </Show>
          <Show when={form?.wasSuccessful}>
            <span> | Child: Form was successful</span>
          </Show>
          <Show when={form?.recentlySuccessful}>
            <span> | Child: Form recently successful</span>
          </Show>
          <Show when={form?.errors.name}>
            <span> | Error: {form?.errors.name}</span>
          </Show>
        </div>
      </Show>

      <button
        type="button"
        onClick={() => form?.setError('name', props.formId ? 'Error from child' : 'Error set from child component')}
      >
        Set Error
      </button>
      <button type="button" onClick={() => form?.clearErrors('name')}>
        Clear Error
      </button>
      <Show when={!props.formId}>
        <button type="button" onClick={() => form?.submit()}>
          Submit from Child
        </button>
        <button type="button" onClick={() => form?.reset()}>
          Reset from Child
        </button>
        <button type="button" onClick={() => form?.defaults()}>
          Set Defaults
        </button>
      </Show>
    </>
  )
}
