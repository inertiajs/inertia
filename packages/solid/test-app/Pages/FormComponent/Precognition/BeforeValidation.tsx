import { Form } from '@inertiajs/solid'
import { isEqual } from 'es-toolkit'
import { Show } from 'solid-js'

export default function PrecognitionBefore() {
  const handleBeforeValidation = (
    newRequest: { data: Record<string, unknown> | null; touched: string[] },
    oldRequest: { data: Record<string, unknown> | null; touched: string[] },
  ) => {
    const payloadIsCorrect =
      isEqual(newRequest, { data: { name: 'block' }, touched: ['name'] }) &&
      isEqual(oldRequest, { data: {}, touched: [] })

    if (payloadIsCorrect && newRequest.data?.name === 'block') {
      return false
    }

    return true
  }

  return (
    <div>
      <h1>Precognition - onBefore</h1>

      <Form action="/precognition/default" method="post" validationTimeout={100}>
        {(form) => (
          <>
            <div>
              <label for="name">Name:</label>
              <input
                id="name"
                name="name"
                onInput={() =>
                  form.validate('name', {
                    onBeforeValidation: handleBeforeValidation,
                  })
                }
              />
              <Show when={form.invalid('name')}>
                <p class="error">{form.errors.name}</p>
              </Show>
            </div>

            <div>
              <label for="email">Email:</label>
              <input id="email" name="email" onInput={() => form.validate('email')} />
              <Show when={form.invalid('email')}>
                <p class="error">{form.errors.email}</p>
              </Show>
            </div>

            <Show when={form.validating}>
              <p class="validating">Validating...</p>
            </Show>

            <button type="submit">Submit</button>
          </>
        )}
      </Form>
    </div>
  )
}
