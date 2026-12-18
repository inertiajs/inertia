import { Form } from '@inertiajs/solid'

export default function SetDefaultsOnSuccessNavigate() {
  return (
    <div>
      <h1>Set Defaults On Success Navigate</h1>

      <Form action="/redirect" method="post" setDefaultsOnSuccess>
        <input type="text" name="name" id="name" value="John" />
        <button type="submit">Submit</button>
      </Form>
    </div>
  )
}
