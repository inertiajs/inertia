import { config, Form } from '@inertiajs/solid'
import { For, Show } from 'solid-js'

export default () => {
  // Set global config for withAllErrors (no prop on the Form component)
  config.set('form.withAllErrors', true)

  return (
    <div>
      <h1>Form Precognition - All Errors via Config</h1>

      <Form action="/precognition/with-all-errors" method="post" validationTimeout={100}>
        {(form) => (
          <>
            <div>
              <input name="name" placeholder="Name" onBlur={() => form.validate('name')} />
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
              <input name="email" placeholder="Email" onBlur={() => form.validate('email')} />
              <Show when={form.invalid('email')}>
                <div>
                  <Show
                    when={Array.isArray(form.errors.email)}
                    fallback={<p id="email-error-0">{form.errors.email}</p>}
                  >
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
          </>
        )}
      </Form>
    </div>
  )
}
