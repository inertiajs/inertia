import { useForm } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  const form = useForm({
    name: '',
  })
    .withPrecognition('post', '/precognition/default')
    .setValidationTimeout(100)

  form.transform((data) => ({ name: String(data.name || '').repeat(2) }))

  return (
    <div>
      <div>
        <input
          value={form.data.name}
          name="name"
          placeholder="Name"
          onInput={(e) => form.setData('name', e.currentTarget.value)}
          onBlur={() => form.validate('name')}
        />
        <Show when={form.invalid('name')}>
          <p>{form.errors.name}</p>
        </Show>
        <Show when={form.valid('name')}>
          <p>Name is valid!</p>
        </Show>
      </div>

      <Show when={form.validating}>
        <p>Validating...</p>
      </Show>
    </div>
  )
}
