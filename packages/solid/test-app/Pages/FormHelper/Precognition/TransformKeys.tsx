import { useForm } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form: any = useForm({
    document: {
      customer: { email: '' },
    },
  })
    .withPrecognition('post', '/precognition/transform-keys')
    .setValidationTimeout(100)

  form.transform((data: { document: { customer: { email: string } } }) => ({ ...data.document }))

  return (
    <div>
      <div>
        <input
          id="email-input"
          value={form.data.document.customer.email}
          name="customer.email"
          placeholder="Email"
          onInput={(e) => form.setData('document.customer.email', e.currentTarget.value)}
          onBlur={() => form.validate('customer.email')}
        />
        <Show when={form.invalid('customer.email')}>
          <p>{form.errors['customer.email']}</p>
        </Show>
        <Show when={form.valid('customer.email')}>
          <p>Email is valid!</p>
        </Show>
      </div>

      <Show when={form.validating}>
        <p>Validating...</p>
      </Show>
    </div>
  )
}
