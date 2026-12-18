import type { FormComponentRef } from '@inertiajs/core'
import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default function Ref() {
  let formRef: FormComponentRef | undefined

  const submitProgrammatically = () => {
    formRef?.submit()
  }

  const resetForm = () => {
    formRef?.reset()
  }

  const resetNameField = () => {
    formRef?.reset('name')
  }

  const clearAllErrors = () => {
    formRef?.clearErrors()
  }

  const setTestError = () => {
    formRef?.setError('name', 'This is a test error')
  }

  const setCurrentAsDefaults = () => {
    formRef?.defaults()
  }

  const callPrecognitionMethods = () => {
    const validator = formRef?.validator()

    if (validator && !formRef?.touched('company') && !formRef?.valid('company')) {
      formRef?.validate({ only: ['company'] })
    }
  }

  return (
    <div>
      <h1>Form Ref Test</h1>

      <Form
        ref={(el) => {
          formRef = el
        }}
        action="/dump/post"
        method="post"
      >
        {(form) => (
          <>
            {/* State display for testing */}
            <div>Form is {form.isDirty ? 'dirty' : 'clean'}</div>
            <Show when={form.hasErrors}>
              <div>Form has errors</div>
            </Show>
            <Show when={form.errors.name}>
              <div id="error_name">{form.errors.name}</div>
            </Show>

            <div>
              <input type="text" name="name" placeholder="Name" value="John Doe" />
            </div>

            <div>
              <input type="email" name="email" placeholder="Email" value="john@example.com" />
            </div>

            <div>
              <button type="submit">Submit via Form</button>
            </div>
          </>
        )}
      </Form>

      <div>
        <button onClick={submitProgrammatically}>Submit Programmatically</button>
        <button onClick={resetForm}>Reset Form</button>
        <button onClick={resetNameField}>Reset Name Field</button>
        <button onClick={clearAllErrors}>Clear Errors</button>
        <button onClick={setTestError}>Set Test Error</button>
        <button onClick={setCurrentAsDefaults}>Set Current as Defaults</button>
        <button onClick={callPrecognitionMethods}>Call Precognition Methods</button>
      </div>
    </div>
  )
}
