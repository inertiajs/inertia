import { Form } from '@inertiajs/solid'

export default () => {
  return (
    <Form action="/non-inertia/download" method="get">
      <input type="text" name="search" id="search" value="test-query" />

      <button type="submit" formtarget="_blank" name="format" value="csv" id="button-blank">
        Button with formTarget blank
      </button>
      <input type="submit" formtarget="_blank" name="type" value="export" id="input-blank" />
    </Form>
  )
}
