import { useForm } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  const form = useForm({
    name: '',
    email: '',
  })
    .withPrecognition('query', '/precognition/default')
    .setValidationTimeout(100)

  return (
    <div>
      <h1>Form Helper Precognition (QUERY)</h1>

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

      <div>
        <input
          value={form.data.email}
          name="email"
          placeholder="Email"
          onInput={(e) => form.setData('email', e.currentTarget.value)}
          onBlur={() => form.validate('email')}
        />
        <Show when={form.invalid('email')}>
          <p>{form.errors.email}</p>
        </Show>
        <Show when={form.valid('email')}>
          <p>Email is valid!</p>
        </Show>
      </div>

      <Show when={form.validating}>
        <p>Validating...</p>
      </Show>

      <button type="button" onClick={() => form.submit()}>
        Submit
      </button>
    </div>
  )
}
