import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div>
      <h1>Form Precognition - Array Errors</h1>

      <Form action="/precognition/with-all-errors" method="post" validationTimeout={100}>
        {(form) => (
          <>
            <div>
              <input name="name" placeholder="Name" onBlur={() => form.validate('name')} />
              <Show when={form.invalid('name')}>
                <p>{form.errors.name}</p>
              </Show>
              <Show when={form.valid('name')}>
                <p>Name is valid!</p>
              </Show>
            </div>

            <div>
              <input name="email" placeholder="Email" onBlur={() => form.validate('email')} />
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
          </>
        )}
      </Form>
    </div>
  )
}
