import { Form } from '@inertiajs/solid'

export default (props: {
  user: {
    name: string
  }
}) => {
  return (
    <Form action="/form-component/default-value" method="patch">
      {(form) => (
        <>
          <h1>Form Default Values</h1>

          <div>
            <label for="name">Name</label>
            <input type="text" name="name" id="name" defaultValue={props.user.name} />
            <div id="error_name">{form.errors['user.name']}</div>
          </div>

          <button type="submit">Submit</button>
        </>
      )}
    </Form>
  )
}
