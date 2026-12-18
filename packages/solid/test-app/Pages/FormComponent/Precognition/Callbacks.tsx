import { Form } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

export default () => {
  const [successCalled, setSuccessCalled] = createSignal(false)
  const [errorCalled, setErrorCalled] = createSignal(false)
  const [finishCalled, setFinishCalled] = createSignal(false)

  return (
    <div>
      <h1>Form Precognition Callbacks</h1>

      <h2>Callbacks Test</h2>
      <Form action="/precognition/default" method="post" validationTimeout={100}>
        {(form) => (
          <>
            <div>
              <input name="name" placeholder="Name" onBlur={() => form.touch('name')} />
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

            <button
              type="button"
              onClick={() => {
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
              }}
            >
              Validate
            </button>
          </>
        )}
      </Form>
    </div>
  )
}
