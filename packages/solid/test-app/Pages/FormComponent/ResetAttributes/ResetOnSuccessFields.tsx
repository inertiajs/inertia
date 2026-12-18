import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div>
      <h1>Reset On Success (Specific Fields) Test</h1>

      <Form method="post" action="/form-component/reset-on-success-fields" resetOnSuccess={['name']}>
        {(form) => (
          <>
            <div>
              <label for="name">Name</label>
              <input type="text" name="name" id="name" value="John Doe" />
              <Show when={form.errors.name}>
                <p id="error_name">{form.errors.name}</p>
              </Show>
            </div>

            <div>
              <label for="email">Email</label>
              <input type="email" name="email" id="email" value="john@doe.biz" />
              <Show when={form.errors.email}>
                <p id="error_email">{form.errors.email}</p>
              </Show>
            </div>

            <button type="submit">Submit</button>
          </>
        )}
      </Form>
    </div>
  )
}
