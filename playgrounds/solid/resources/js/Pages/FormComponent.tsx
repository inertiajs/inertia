import { Form, Head } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

const FormComponent = () => {
  const [customHeaders, setCustomHeaders] = createSignal({ 'X-Custom-Header': 'Demo-Value' })
  const [errorBag, setErrorBag] = createSignal('custom-bag')

  return (
    <>
      <Head title="Form Component" />

      <h1 class="text-3xl">Form Component</h1>

      <Form
        action="/form-component"
        method="post"
        headers={customHeaders()}
        errorBag={errorBag()}
        options={{
          only: ['foo'],
          reset: ['bar'],
        }}
        transform={(data) => ({ ...data, demo: 'data' })}
        class="mt-6 max-w-2xl space-y-6"
      >
        {(form) => (
          <>
            <div class="rounded border border-gray-200 bg-gray-50 p-4">
              <h3 class="mb-3 text-lg font-medium">Form Status (slot props)</h3>
              <div class="grid grid-cols-2 gap-4 text-sm">
                <div>
                  isDirty:{' '}
                  <span class={`font-mono ${form.isDirty ? 'text-orange-600' : 'text-gray-500'}`}>
                    {String(form.isDirty)}
                  </span>
                </div>
                <div>
                  hasErrors:{' '}
                  <span class={`font-mono ${form.hasErrors ? 'text-red-600' : 'text-gray-500'}`}>
                    {String(form.hasErrors)}
                  </span>
                </div>
                <div>
                  processing:{' '}
                  <span class={`font-mono ${form.processing ? 'text-blue-600' : 'text-gray-500'}`}>
                    {String(form.processing)}
                  </span>
                </div>
                <div>
                  wasSuccessful:{' '}
                  <span class={`font-mono ${form.wasSuccessful ? 'text-green-600' : 'text-gray-500'}`}>
                    {String(form.wasSuccessful)}
                  </span>
                </div>
                <div>
                  recentlySuccessful:{' '}
                  <span class={`font-mono ${form.recentlySuccessful ? 'text-green-600' : 'text-gray-500'}`}>
                    {String(form.recentlySuccessful)}
                  </span>
                </div>
                <Show when={form.progress}>
                  {(progress) => (
                    <div>
                      progress: <span class="font-mono text-blue-600">{Math.round(progress().percentage ?? 0)}%</span>
                    </div>
                  )}
                </Show>
              </div>
            </div>

            <Show when={form.isDirty}>
              <div class="rounded border border-amber-100 bg-amber-50 p-3 text-amber-800">
                There are unsaved changes!
              </div>
            </Show>

            <div class="space-y-4">
              <div>
                <label class="block font-medium" for="name">
                  Name
                </label>
                <input
                  type="text"
                  name="name"
                  id="name"
                  placeholder="Enter your name"
                  class={`mt-1 w-full appearance-none rounded border px-2 py-1 shadow-sm ${form.errors.name ? 'border-red-500' : ''}`}
                />
                <Show when={form.errors.name}>
                  <div class="mt-1 text-sm text-red-600">{form.errors.name}</div>
                </Show>
              </div>

              <div>
                <label class="block font-medium" for="avatar">
                  Avatar
                </label>
                <input
                  type="file"
                  name="avatar"
                  id="avatar"
                  class="mt-1 w-full appearance-none rounded border px-2 py-1 shadow-sm"
                />
                <Show when={form.errors.avatar}>
                  <div class="mt-1 text-sm text-red-600">{form.errors.avatar}</div>
                </Show>
              </div>

              <div>
                <label class="block font-medium" for="skills">
                  Skills (Multiple)
                </label>
                <select
                  name="skills[]"
                  id="skills"
                  multiple
                  class="mt-1 w-full appearance-none rounded border px-2 py-1 shadow-sm"
                >
                  <option value="vue">Vue.js</option>
                  <option value="react">React</option>
                  <option value="laravel">Laravel</option>
                  <option value="tailwind">Tailwind CSS</option>
                </select>
                <Show when={form.errors.skills}>
                  <div class="mt-1 text-sm text-red-600">{form.errors.skills}</div>
                </Show>
              </div>

              <div>
                <label class="block font-medium">Tags</label>
                <div class="mt-1 space-y-2">
                  <input
                    type="text"
                    name="tags[]"
                    placeholder="Tag 1"
                    class="w-full appearance-none rounded border px-2 py-1 shadow-sm"
                  />
                  <Show when={form.errors['tags.0']}>
                    <div class="text-sm text-red-600">{form.errors['tags.0']}</div>
                  </Show>
                  <input
                    type="text"
                    name="tags[]"
                    placeholder="Tag 2"
                    class="w-full appearance-none rounded border px-2 py-1 shadow-sm"
                  />
                  <Show when={form.errors['tags.1']}>
                    <div class="text-sm text-red-600">{form.errors['tags.1']}</div>
                  </Show>
                </div>
              </div>

              <div>
                <label class="block font-medium">Address</label>
                <div class="mt-1 grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    name="user[address][street]"
                    placeholder="Street"
                    class="appearance-none rounded border px-2 py-1 shadow-sm"
                  />
                  <input
                    type="text"
                    name="user[address][city]"
                    placeholder="City"
                    class="appearance-none rounded border px-2 py-1 shadow-sm"
                  />
                </div>
              </div>
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={form.processing}
                class="rounded bg-slate-800 px-4 py-2 text-white disabled:opacity-50"
              >
                Submit
              </button>

              <button type="button" onClick={() => form.reset()} class="rounded bg-gray-500 px-4 py-2 text-white">
                Reset
              </button>

              <button
                type="button"
                onClick={() => form.setError({ name: 'Name is required', avatar: 'Please select a file' })}
                class="rounded bg-red-500 px-4 py-2 text-white"
              >
                Set Errors
              </button>

              <button
                type="button"
                onClick={() => form.clearErrors()}
                class="rounded bg-green-500 px-4 py-2 text-white"
              >
                Clear Errors
              </button>
            </div>
          </>
        )}
      </Form>

      <div class="mt-8 max-w-2xl space-y-4">
        <h2 class="text-2xl">Form Configuration</h2>

        <div class="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div class="space-y-1 rounded border border-gray-200 bg-gray-50 p-4 text-sm">
            <div>
              <strong>Headers:</strong> <code class="text-xs">{JSON.stringify(customHeaders())}</code>
            </div>
            <div>
              <strong>Error Bag:</strong> <code>{errorBag()}</code>
            </div>
            <div>
              <strong>Only:</strong> <code>['foo']</code>
            </div>
            <div>
              <strong>Reset:</strong> <code>['bar']</code>
            </div>
            <div>
              <strong>Method:</strong> <code>POST</code>
            </div>
          </div>

          <div class="space-y-3">
            <div>
              <label class="block text-sm font-medium">Error Bag</label>
              <input
                type="text"
                value={errorBag()}
                onInput={(e) => setErrorBag(e.currentTarget.value)}
                class="mt-1 w-full appearance-none rounded border px-2 py-1 shadow-sm"
                placeholder="Error bag name"
              />
            </div>

            <div>
              <label class="block text-sm font-medium">Custom Header Value</label>
              <input
                type="text"
                value={customHeaders()['X-Custom-Header']}
                onInput={(e) => setCustomHeaders({ 'X-Custom-Header': e.currentTarget.value })}
                class="mt-1 w-full appearance-none rounded border px-2 py-1 shadow-sm"
                placeholder="Header value"
              />
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export default FormComponent
