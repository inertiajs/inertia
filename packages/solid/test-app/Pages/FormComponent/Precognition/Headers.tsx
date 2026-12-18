import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default function PrecognitionHeaders() {
  return (
    <div>
      <h1>Precognition - Custom Headers</h1>

      <Form
        action="/precognition/headers"
        method="post"
        headers={{ 'X-Custom-Header': 'custom-value' }}
        validationTimeout={100}
      >
        {(form) => (
          <>
            <div>
              <input name="name" placeholder="Name" onBlur={() => form.validate('name')} />
              <Show when={form.invalid('name')}>
                <p>{form.errors.name}</p>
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
