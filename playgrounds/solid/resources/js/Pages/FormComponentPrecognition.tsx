import type { FormComponentMethods } from '@inertiajs/core'
import { Form, Head } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

const FormComponentPrecognition = () => {
  const [validateFiles, setValidateFiles] = createSignal(false)
  const [validationTimeout, setValidationTimeout] = createSignal(1500)

  const [callbacks, setCallbacks] = createSignal({
    success: false,
    error: false,
    finish: false,
  })

  const validateWithCallbacks = (validate: FormComponentMethods['validate']) => {
    setCallbacks({ success: false, error: false, finish: false })

    validate({
      onPrecognitionSuccess: () => setCallbacks((prev) => ({ ...prev, success: true })),
      onValidationError: () => setCallbacks((prev) => ({ ...prev, error: true })),
      onFinish: () => setCallbacks((prev) => ({ ...prev, finish: true })),
      onBeforeValidation: (newReq) => {
        if (newReq.data?.name === 'block') {
          alert('Validation blocked by onBeforeValidation!')
          return false
        }
      },
    })
  }

  return (
    <>
      <Head title="Form Component Precognition" />
      <h1 class="text-3xl">Form Component Precognition</h1>

      <Form
        action="/form-component/precognition"
        method="post"
        validateFiles={validateFiles()}
        validationTimeout={validationTimeout()}
        class="mt-6 max-w-2xl space-y-6"
      >
        {(form) => (
          <>
            {/* Status Display */}
            <div class="rounded border border-gray-200 bg-gray-50 p-4">
              <h3 class="mb-3 text-lg font-medium">Validation Status (slot props)</h3>
              <div class="grid grid-cols-2 gap-4 text-sm">
                <div>
                  validating:{' '}
                  <span class={`font-mono ${form.validating ? 'text-blue-600' : 'text-gray-500'}`}>
                    {String(form.validating)}
                  </span>
                </div>
                <div>
                  processing:{' '}
                  <span class={`font-mono ${form.processing ? 'text-blue-600' : 'text-gray-500'}`}>
                    {String(form.processing)}
                  </span>
                </div>
                <div>
                  touched():{' '}
                  <span class={`font-mono ${form.touched() ? 'text-orange-600' : 'text-gray-500'}`}>
                    {String(form.touched())}
                  </span>
                </div>
                <div>
                  touched('name'):{' '}
                  <span class={`font-mono ${form.touched('name') ? 'text-orange-600' : 'text-gray-500'}`}>
                    {String(form.touched('name'))}
                  </span>
                </div>
                <div>
                  touched('email'):{' '}
                  <span class={`font-mono ${form.touched('email') ? 'text-orange-600' : 'text-gray-500'}`}>
                    {String(form.touched('email'))}
                  </span>
                </div>
              </div>
            </div>

            {/* Form Fields */}
            <div class="space-y-4">
              {/* Name Input */}
              <div>
                <label class="block font-medium" for="name">
                  Name
                </label>
                <input
                  type="text"
                  name="name"
                  id="name"
                  placeholder="Enter your name (min 3 chars)"
                  onBlur={() => form.validate('name')}
                  class={`mt-1 w-full appearance-none rounded border px-2 py-1 shadow-sm ${
                    form.invalid('name') ? 'border-red-500' : form.valid('name') ? 'border-green-500' : ''
                  }`}
                />
                <Show when={form.invalid('name')}>
                  <div class="mt-1 text-sm text-red-600">{form.errors.name}</div>
                </Show>
                <Show when={form.valid('name')}>
                  <div class="mt-1 text-sm text-green-600">Valid!</div>
                </Show>
              </div>

              {/* Email Input */}
              <div>
                <label class="block font-medium" for="email">
                  Email
                </label>
                <input
                  type="email"
                  name="email"
                  id="email"
                  placeholder="Enter your email"
                  onBlur={() => form.validate('email')}
                  class={`mt-1 w-full appearance-none rounded border px-2 py-1 shadow-sm ${
                    form.invalid('email') ? 'border-red-500' : form.valid('email') ? 'border-green-500' : ''
                  }`}
                />
                <Show when={form.invalid('email')}>
                  <div class="mt-1 text-sm text-red-600">{form.errors.email}</div>
                </Show>
                <Show when={form.valid('email')}>
                  <div class="mt-1 text-sm text-green-600">Valid!</div>
                </Show>
              </div>

              {/* File Input */}
              <div>
                <label class="block font-medium" for="avatar">
                  Avatar
                </label>
                <input
                  type="file"
                  name="avatar"
                  id="avatar"
                  onChange={() => form.validate('avatar')}
                  class={`mt-1 w-full appearance-none rounded border px-2 py-1 shadow-sm ${
                    form.invalid('avatar') ? 'border-red-500' : form.valid('avatar') ? 'border-green-500' : ''
                  }`}
                />
                <Show when={form.invalid('avatar')}>
                  <div class="mt-1 text-sm text-red-600">{form.errors.avatar}</div>
                </Show>
                <Show when={form.valid('avatar')}>
                  <div class="mt-1 text-sm text-green-600">Valid!</div>
                </Show>
              </div>
            </div>

            {/* Action Buttons */}
            <div class="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={form.processing}
                class="rounded bg-slate-800 px-4 py-2 text-white disabled:opacity-50"
              >
                Submit
              </button>

              <button
                type="button"
                onClick={() => form.validate()}
                class="rounded border border-slate-300 px-4 py-2 hover:bg-slate-50"
              >
                Validate Touched
              </button>

              <button
                type="button"
                onClick={() => form.touch('name')}
                class="rounded border border-slate-300 px-4 py-2 hover:bg-slate-50"
              >
                Touch Name
              </button>

              <button
                type="button"
                onClick={() => validateWithCallbacks(form.validate)}
                class="rounded border border-slate-300 px-4 py-2 hover:bg-slate-50"
              >
                Validate with Callbacks
              </button>
            </div>

            {/* Callbacks Display */}
            <div class="rounded border border-gray-200 bg-gray-50 p-4">
              <h3 class="mb-3 text-lg font-medium">Validation Callbacks</h3>
              <p class="mb-3 text-sm text-gray-600">
                Enter "block" in the name field to test onBeforeValidation blocking.
              </p>
              <div class="grid grid-cols-3 gap-4 text-sm">
                <div>
                  onPrecognitionSuccess:{' '}
                  <span class={`font-mono ${callbacks().success ? 'text-green-600' : 'text-gray-500'}`}>
                    {String(callbacks().success)}
                  </span>
                </div>
                <div>
                  onValidationError:{' '}
                  <span class={`font-mono ${callbacks().error ? 'text-red-600' : 'text-gray-500'}`}>
                    {String(callbacks().error)}
                  </span>
                </div>
                <div>
                  onFinish:{' '}
                  <span class={`font-mono ${callbacks().finish ? 'text-blue-600' : 'text-gray-500'}`}>
                    {String(callbacks().finish)}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
      </Form>

      {/* Configuration */}
      <div class="mt-8 max-w-2xl space-y-4">
        <h2 class="text-2xl">Configuration</h2>

        <div class="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div class="rounded border border-gray-200 bg-gray-50 p-4">
            <div class="space-y-1 text-sm">
              <div>
                <strong>Validate Files:</strong> <code>{String(validateFiles())}</code>
              </div>
              <div>
                <strong>Validation Timeout:</strong> <code>{validationTimeout()}ms</code>
              </div>
              <div>
                <strong>Method:</strong> <code>POST</code>
              </div>
            </div>
          </div>

          <div class="space-y-3">
            <div>
              <label class="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={validateFiles()}
                  onChange={(e) => setValidateFiles(e.currentTarget.checked)}
                  class="rounded"
                />
                <span class="text-sm">Enable file validation</span>
              </label>
            </div>

            <div>
              <label class="block text-sm font-medium">Validation Timeout</label>
              <select
                value={validationTimeout()}
                onChange={(e) => setValidationTimeout(Number(e.currentTarget.value))}
                class="mt-1 w-full appearance-none rounded border px-2 py-1 shadow-sm"
              >
                <option value={500}>500ms</option>
                <option value={1000}>1000ms</option>
                <option value={1500}>1500ms</option>
                <option value={2000}>2000ms</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export default FormComponentPrecognition
