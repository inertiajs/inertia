import { useForm } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  const form = useForm({
    name: '',
    handle: '',
  })

  return (
    <div>
      <label>
        Name
        <input
          type="text"
          id="name"
          name="name"
          value={form.data.name}
          onInput={(e) => form.setData('name', e.currentTarget.value)}
        />
      </label>
      <Show when={form.errors.name}>
        <span id="name-error">{form.errors.name}</span>
      </Show>

      <label>
        Handle
        <input
          type="text"
          id="handle"
          name="handle"
          value={form.data.handle}
          onInput={(e) => form.setData('handle', e.currentTarget.value)}
        />
      </label>
      <Show when={form.errors.handle}>
        <span id="handle-error">{form.errors.handle}</span>
      </Show>

      <button onClick={() => form.post('/form-helper/errors/clear-on-resubmit')} id="submit">
        Submit
      </button>

      <span class="errors-status">Form has {form.hasErrors ? '' : 'no '}errors</span>
    </div>
  )
}
