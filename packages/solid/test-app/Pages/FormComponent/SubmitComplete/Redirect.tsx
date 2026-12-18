import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div>
      <h1>Form Redirect Test</h1>

      <Form method="post" onSubmitComplete={(form) => form.reset('name')}>
        {(form) => (
          <>
            <div>
              <input type="text" name="name" id="name" placeholder="Name" value="John Doe" />
              <Show when={form.errors.name}>
                <p id="error_name">{form.errors.name}</p>
              </Show>
            </div>

            <div>
              <button type="submit">Submit</button>
            </div>
          </>
        )}
      </Form>
    </div>
  )
}
