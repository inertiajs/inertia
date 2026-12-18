import { useForm } from '@inertiajs/solid'
import { isEqual } from 'es-toolkit'
import { Show } from 'solid-js'

export default () => {
  const form = useForm({
    name: '',
    email: '',
  })
    .withPrecognition('post', '/precognition/default')
    .setValidationTimeout(100)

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
      <div>
        <input
          value={form.data.name}
          name="name"
          placeholder="Name"
          onInput={(e) => form.setData('name', e.currentTarget.value)}
          onBlur={() =>
            form.validate('name', {
              onBeforeValidation: handleBeforeValidation,
            })
          }
        />
        <Show when={form.invalid('name')}>
          <p>{form.errors.name}</p>
        </Show>
        <Show when={form.valid('name')}>
          <p>Name is valid!</p>
        </Show>
      </div>

      <div>
        <input
          value={form.data.email}
          name="email"
          placeholder="Email"
          onInput={(e) => form.setData('email', e.currentTarget.value)}
          onBlur={() => form.validate('email')}
        />
        <Show when={form.invalid('email')}>
          <p>{form.errors.email}</p>
        </Show>
        <Show when={form.valid('email')}>
          <p>Email is valid!</p>
        </Show>
      </div>

      <Show when={form.validating}>
        <p>Validating...</p>
      </Show>
    </div>
  )
}
