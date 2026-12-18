import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default (props: { disable: boolean }) => {
  return (
    <div>
      <h1>Form Disable While Processing Test</h1>

      <Form
        method="post"
        action={`/form-component/disable-while-processing/${props.disable ? 'yes' : 'no'}/submit`}
        disableWhileProcessing={props.disable}
      >
        {(form) => (
          <>
            <div>
              <input type="text" name="name" placeholder="Name" value="John Doe" />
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
