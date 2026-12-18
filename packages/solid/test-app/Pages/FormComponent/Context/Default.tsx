import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'
import ChildComponent from './ChildComponent'
import NestedComponent from './NestedComponent'
import OutsideFormComponent from './OutsideFormComponent'

export default () => (
  <>
    <Form action="/dump/post" method="post">
      {(form) => (
        <>
          <div>
            <span>Parent: Form is {form.isDirty ? 'dirty' : 'clean'}</span>
            <Show when={form.hasErrors}>
              <span> | Parent: Form has errors</span>
            </Show>
            <Show when={form.errors.name}>
              <span> | {form.errors.name}</span>
            </Show>
          </div>

          <input type="text" name="name" value="John Doe" />
          <input type="email" name="email" value="john@example.com" />

          <ChildComponent />
          <NestedComponent />
        </>
      )}
    </Form>

    <OutsideFormComponent />
  </>
)
