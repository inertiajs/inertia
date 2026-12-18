import { useForm } from '@inertiajs/solid'
import { NamedInputEvent } from 'laravel-precognition'
import { Show } from 'solid-js'

export default () => {
  const form = useForm({
    name: '',
    email: '',
    company: '',
  })
    .withPrecognition('post', '/precognition/default')
    .setValidationTimeout(100)

  return (
    <div>
      <h1>Compatibility Test Page</h1>

      <div>
        <input
          value={form.data.name}
          name="name"
          placeholder="Name"
          onInput={(e) => form.setData('name', e.currentTarget.value)}
          onBlur={() => form.validate('name')}
        />
        <Show when={form.invalid('name')}>
          <p id="name-error">{form.errors.name}</p>
        </Show>
        <Show when={form.valid('name')}>
          <p id="name-valid">Name is valid!</p>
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
          <p id="email-error">{form.errors.email}</p>
        </Show>
        <Show when={form.valid('email')}>
          <p id="email-valid">Email is valid!</p>
        </Show>
      </div>

      <div>
        <input
          value={form.data.company}
          name="company"
          placeholder="Company"
          onFocus={(e) => {
            const event = e as any as NamedInputEvent // eslint-disable-line @typescript-eslint/no-explicit-any
            form.forgetError(event)
            form.touch(event)
          }}
          onInput={(e) => form.setData('company', e.currentTarget.value)}
          onBlur={() => form.validate('company')}
        />
        <Show when={form.invalid('company')}>
          <p id="company-error">{form.errors.company}</p>
        </Show>
        <Show when={form.valid('company')}>
          <p id="company-valid">company is valid!</p>
        </Show>
      </div>

      <Show when={form.validating}>
        <p id="validating">Validating...</p>
      </Show>

      {/* Test compatibility methods */}
      <div style={{ 'margin-top': '20px' }}>
        <button
          type="button"
          id="test-setErrors"
          onClick={() =>
            form.setErrors({ name: 'setErrors test', email: 'setErrors email test', company: 'setErrors company test' })
          }
        >
          Test setErrors()
        </button>

        <button type="button" id="test-forgetError" onClick={() => form.forgetError('name')}>
          Test forgetError()
        </button>

        <button type="button" id="test-touch-array" onClick={() => form.touch(['name', 'email'])}>
          Test touch([])
        </button>

        <button type="button" id="test-touch-spread" onClick={() => form.touch('name', 'email')}>
          Test touch(...args)
        </button>
      </div>

      <div style={{ 'margin-top': '20px' }}>
        <p id="touched-name">Name touched: {form.touched('name') ? 'yes' : 'no'}</p>
        <p id="touched-email">Email touched: {form.touched('email') ? 'yes' : 'no'}</p>
        <p id="touched-company">Company touched: {form.touched('company') ? 'yes' : 'no'}</p>
        <p id="touched-any">Any touched: {form.touched() ? 'yes' : 'no'}</p>
      </div>
    </div>
  )
}
