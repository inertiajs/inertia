import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div>
      <h1>OnSubmitComplete Reset Test</h1>

      <Form method="post" onSubmitComplete={(props) => props.reset('name')}>
        {(form) => (
          <>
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
