import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div>
      <h1>Precognition - Cancel Tests</h1>

      <h2>Auto Cancel Test</h2>
      <Form action="/precognition/default?slow=1" method="post" validationTimeout={100}>
        {(form) => (
          <>
            <div>
              <input id="auto-cancel-name-input" name="name" placeholder="Name" onBlur={() => form.validate('name')} />
              <Show when={form.invalid('name')}>
                <p class="error">{form.errors.name}</p>
              </Show>
            </div>

            <Show when={form.validating}>
              <p class="validating">Validating...</p>
            </Show>

            <button type="submit">Submit</button>
          </>
        )}
      </Form>
    </div>
  )
}
