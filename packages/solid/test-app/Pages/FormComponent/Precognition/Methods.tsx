import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div>
      <h1>Form Precognition - Touch, Reset & Validate</h1>

      <Form action="/precognition/default" method="post" validationTimeout={100}>
        {(form) => (
          <>
            <div>
              <input name="name" placeholder="Name" onBlur={() => form.touch('name')} />
              <Show when={form.invalid('name')}>
                <p>{form.errors.name}</p>
              </Show>
            </div>

            <div>
              <input name="email" placeholder="Email" onBlur={() => form.touch('email')} />
              <Show when={form.invalid('email')}>
                <p>{form.errors.email}</p>
              </Show>
            </div>

            <Show when={form.validating}>
              <p>Validating...</p>
            </Show>

            <p id="name-touched">{form.touched('name') ? 'Name is touched' : 'Name is not touched'}</p>
            <p id="email-touched">{form.touched('email') ? 'Email is touched' : 'Email is not touched'}</p>
            <p id="any-touched">{form.touched() ? 'Form has touched fields' : 'Form has no touched fields'}</p>

            <button type="button" onClick={() => form.validate()}>
              Validate All Touched
            </button>
            <button type="button" onClick={() => form.validate('name')}>
              Validate Name
            </button>
            <button type="button" onClick={() => form.validate({ only: ['name', 'email'] })}>
              Validate Name and Email
            </button>
            <button type="button" onClick={() => form.touch('name', 'email')}>
              Touch Name and Email
            </button>
            <button
              type="button"
              onClick={() => {
                form.touch('name')
                form.touch('name')
              }}
            >
              Touch Name Twice
            </button>
            <button type="button" onClick={() => form.reset()}>
              Reset All
            </button>
            <button type="button" onClick={() => form.reset('name')}>
              Reset Name
            </button>
            <button type="button" onClick={() => form.reset('name', 'email')}>
              Reset Name and Email
            </button>
          </>
        )}
      </Form>
    </div>
  )
}
