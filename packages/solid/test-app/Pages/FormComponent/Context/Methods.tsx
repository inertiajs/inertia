import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'
import MethodsTestComponent from './MethodsTestComponent'

export default () => (
  <Form action="/form-component/context/methods" method="post">
    {(form) => (
      <>
        <Show when={Object.keys(form.errors).length > 0}>
          <pre>{JSON.stringify(form.errors, null, 2)}</pre>
        </Show>

        <input type="text" name="name" value="Initial Name" />
        <input type="email" name="email" value="initial@example.com" />
        <textarea name="bio" value="Initial bio" />

        <MethodsTestComponent />
      </>
    )}
  </Form>
)
