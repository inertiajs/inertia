import { useForm } from '@inertiajs/solid'
import type { JSX } from '@solidjs/web'
import { createEffect, createSignal, Show } from 'solid-js'

export default () => {
  const form = useForm<{
    name: string
    avatar: File | null
  }>({
    name: '',
    avatar: null,
  })
    .withPrecognition('post', '/precognition/files')
    .setValidationTimeout(100)

  const [validateFiles, setValidateFiles] = createSignal(false)

  createEffect(
    () => validateFiles(),
    (enabled) => {
      if (enabled) {
        form.validateFiles()
      } else {
        form.withoutFileValidation()
      }
    },
  )

  const handleFileChange: JSX.EventHandler<HTMLInputElement, Event> = (e) => {
    const file = e.currentTarget.files?.[0] || null
    form.setData('avatar', file)
  }

  return (
    <div>
      <div>
        <input
          value={form.data.name}
          name="name"
          placeholder="Name"
          onInput={(e) => form.setData('name', e.currentTarget.value)}
          onBlur={() => form.validate('name')}
        />
        <Show when={form.invalid('name')}>
          <p>{form.errors.name}</p>
        </Show>
        <Show when={form.valid('name')}>
          <p>Name is valid!</p>
        </Show>
      </div>

      <div>
        <input type="file" name="avatar" id="avatar" onChange={handleFileChange} />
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

      <button type="button" onClick={() => setValidateFiles(!validateFiles())}>
        Toggle Validate Files ({validateFiles() ? 'enabled' : 'disabled'})
      </button>

      <button type="button" onClick={() => form.validate({ only: ['name', 'avatar'] })}>
        Validate Both
      </button>
    </div>
  )
}
