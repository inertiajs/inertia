import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div>
      <h1>Form Precognition (QUERY)</h1>

      <Form action="/precognition/default" method="query" validationTimeout={100}>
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

            <button type="submit">Submit</button>
          </>
        )}
      </Form>
    </div>
  )
}
