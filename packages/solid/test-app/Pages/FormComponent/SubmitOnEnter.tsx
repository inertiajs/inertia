import { Form } from '@inertiajs/solid'

export default () => {
  return (
    <div>
      <h1>Form Submit On Enter</h1>

      <Form action="/dump/post" method="post">
        {(form) => (
          <textarea
            name="message"
            id="message"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                form.submit()
              }
            }}
          />
        )}
      </Form>
    </div>
  )
}
