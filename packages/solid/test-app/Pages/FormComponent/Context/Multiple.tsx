import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'
import ChildComponent from './ChildComponent'

export default () => (
  <>
    <Form action="/dump/post" method="post">
      {(form) => (
        <>
          <div>
            <span>Form 1 Parent: {form.isDirty ? 'dirty' : 'clean'}</span>
            <Show when={form.errors.name}>
              <span> | Error: {form.errors.name}</span>
            </Show>
          </div>
          <input type="text" name="name" value="Form 1 Name" />
          <ChildComponent formId="form1" />
        </>
      )}
    </Form>

    <Form action="/dump/post" method="post">
      {(form) => (
        <>
          <div>
            <span>Form 2 Parent: {form.isDirty ? 'dirty' : 'clean'}</span>
            <Show when={form.errors.name}>
              <span> | Error: {form.errors.name}</span>
            </Show>
          </div>
          <input type="text" name="name" value="Form 2 Name" />
          <ChildComponent formId="form2" />
        </>
      )}
    </Form>
  </>
)
