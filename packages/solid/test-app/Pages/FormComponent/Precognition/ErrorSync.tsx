import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div>
      <h1>Precognition Error Sync Test</h1>

      <Form action="/precognition/error-sync" method="post" validationTimeout={100}>
        {(form) => (
          <>
            <div>
              <input name="name" placeholder="Name" onBlur={() => form.validate('name')} />
              <Show when={form.invalid('name')}>
                <p id="name-error">{form.errors.name}</p>
              </Show>
            </div>

            <div>
              <input name="email" placeholder="Email" onBlur={() => form.validate('email')} />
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
          </>
        )}
      </Form>
    </div>
  )
}
