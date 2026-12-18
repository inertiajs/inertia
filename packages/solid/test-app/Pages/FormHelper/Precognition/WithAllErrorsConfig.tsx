import { config, useForm } from '@inertiajs/solid'
import { For, Show } from 'solid-js'

export default () => {
  // Set global config for withAllErrors (no .withAllErrors() call on the form)
  config.set('form.withAllErrors', true)

  const form = useForm({
    name: '',
    email: '',
  })
    .withPrecognition('post', '/precognition/with-all-errors')
    .setValidationTimeout(100)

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
          <div>
            <Show when={Array.isArray(form.errors.name)} fallback={<p id="name-error-0">{form.errors.name}</p>}>
              <For each={form.errors.name as unknown as string[]}>
                {(error, index) => <p id={`name-error-${index()}`}>{error}</p>}
              </For>
            </Show>
          </div>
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
          <div>
            <Show when={Array.isArray(form.errors.email)} fallback={<p id="email-error-0">{form.errors.email}</p>}>
              <For each={form.errors.email as unknown as string[]}>
                {(error, index) => <p id={`email-error-${index()}`}>{error}</p>}
              </For>
            </Show>
          </div>
        </Show>
        <Show when={form.valid('email')}>
          <p>Email is valid!</p>
        </Show>
      </div>

      <Show when={form.validating}>
        <p>Validating...</p>
      </Show>
    </div>
  )
}
