import { useForm } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

export default () => {
  const form = useForm({
    name: '',
    email: '',
  })
    .withPrecognition('post', '/precognition/default')
    .setValidationTimeout(100)

  const [successCalled, setSuccessCalled] = createSignal(false)
  const [errorCalled, setErrorCalled] = createSignal(false)
  const [finishCalled, setFinishCalled] = createSignal(false)

  const handleValidate = () => {
    setSuccessCalled(false)
    setErrorCalled(false)
    setFinishCalled(false)
    form.validate({
      onPrecognitionSuccess: () => {
        setSuccessCalled(true)
      },
      onValidationError: () => {
        setErrorCalled(true)
      },
      onFinish: () => {
        setFinishCalled(true)
      },
    })
  }

  return (
    <div>
      <div>
        <input
          value={form.data.name}
          name="name"
          placeholder="Name"
          onInput={(e) => form.setData('name', e.currentTarget.value)}
          onBlur={() => form.touch('name')}
        />
        <Show when={form.invalid('name')}>
          <p>{form.errors.name}</p>
        </Show>
        <Show when={form.valid('name')}>
          <p>Name is valid!</p>
        </Show>
      </div>

      <Show when={form.validating}>
        <p>Validating...</p>
      </Show>
      <Show when={successCalled()}>
        <p>onPrecognitionSuccess called!</p>
      </Show>
      <Show when={errorCalled()}>
        <p>onValidationError called!</p>
      </Show>
      <Show when={finishCalled()}>
        <p>onFinish called!</p>
      </Show>

      <button type="button" onClick={handleValidate}>
        Validate
      </button>
    </div>
  )
}
