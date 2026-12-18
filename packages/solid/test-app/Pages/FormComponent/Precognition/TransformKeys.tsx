import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

const transformData = (data: Record<string, any>) => {
  const document = data.document || {}
  return document
}

export default () => {
  return (
    <div>
      <h1>Form Precognition Transform Keys</h1>

      <Form action="/precognition/transform-keys" method="post" validationTimeout={100} transform={transformData}>
        {(form) => (
          <>
            <div>
              <input
                id="email-input"
                name="document[customer][email]"
                placeholder="Email"
                onBlur={() => form.validate('customer.email')}
              />
              <Show when={form.invalid('customer.email')}>
                <p>{form.errors['customer.email']}</p>
              </Show>
              <Show when={form.valid('customer.email')}>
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
