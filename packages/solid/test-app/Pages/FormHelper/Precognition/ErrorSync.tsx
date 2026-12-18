import { useForm } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  const form = useForm({
    name: '',
    email: '',
  })
    .withPrecognition('post', '/precognition/error-sync')
    .setValidationTimeout(100)

  const handleSubmit = (e: SubmitEvent) => {
    e.preventDefault()
    form.submit()
  }

  return (
    <div>
      <h1>Precognition Error Sync Test (Form Helper)</h1>

      <form onSubmit={handleSubmit}>
        <div>
          <input
            value={form.data.name}
            name="name"
            placeholder="Name"
            onInput={(e) => form.setData('name', e.currentTarget.value)}
            onBlur={() => form.validate('name')}
          />
          <Show when={form.invalid('name')}>
            <p id="name-error">{form.errors.name}</p>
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
            <p id="email-error">{form.errors.email}</p>
          </Show>
        </div>

        <Show when={form.validating}>
          <p id="validating">Validating...</p>
        </Show>

        <button type="submit" id="submit-btn">
          Submit
        </button>
      </form>
    </div>
  )
}
