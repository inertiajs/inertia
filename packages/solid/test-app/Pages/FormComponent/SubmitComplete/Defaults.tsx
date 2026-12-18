import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div>
      <h1>OnSubmitComplete Defaults Test</h1>

      <Form method="post" onSubmitComplete={(props) => props.defaults()}>
        {(form) => (
          <>
            <div>
              <p id="dirty-status">{form.isDirty ? 'Form is dirty' : 'Form is clean'}</p>
            </div>

            <div>
              <input type="text" name="name" id="name" placeholder="Name" value="John Doe" />
              <Show when={form.errors.name}>
                <p id="error_name">{form.errors.name}</p>
              </Show>
            </div>

            <div>
              <input type="email" name="email" id="email" placeholder="Email" value="john@doe.biz" />
              <Show when={form.errors.email}>
                <p id="error_email">{form.errors.email}</p>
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
