import { Form } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

export default () => {
  const [validateFilesEnabled, setValidateFilesEnabled] = createSignal(false)

  return (
    <div>
      <h1>Form Precognition Files</h1>

      <Form action="/precognition/files" method="post" validationTimeout={100} validateFiles={validateFilesEnabled()}>
        {(form) => (
          <>
            <div>
              <input name="name" placeholder="Name" onBlur={() => form.validate('name')} />
              <Show when={form.invalid('name')}>
                <p>{form.errors.name}</p>
              </Show>
              <Show when={form.valid('name')}>
                <p>Name is valid!</p>
              </Show>
            </div>

            <div>
              <input type="file" name="avatar" id="avatar" />
              <Show when={form.invalid('avatar')}>
                <p>{form.errors.avatar}</p>
              </Show>
              <Show when={form.valid('avatar')}>
                <p>Avatar is valid!</p>
              </Show>
            </div>

            <Show when={form.validating}>
              <p>Validating...</p>
            </Show>

            <button type="button" onClick={() => setValidateFilesEnabled((enabled) => !enabled)}>
              Toggle Validate Files ({validateFilesEnabled() ? 'enabled' : 'disabled'})
            </button>

            <button type="button" onClick={() => form.validate({ only: ['name', 'avatar'] })}>
              Validate Both
            </button>
          </>
        )}
      </Form>
    </div>
  )
}
