import { Head, useForm } from '@inertiajs/solid'
import { Show } from 'solid-js'

const Form = () => {
  const form = useForm('NewUser', {
    name: '',
    company: '',
    role: '',
  })

  function submit(e: SubmitEvent) {
    e.preventDefault()
    form.post('/user')
  }

  return (
    <>
      <Head title="Form" />
      <h1 class="text-3xl">Form</h1>
      <form onSubmit={submit} class="mt-6 max-w-md space-y-4">
        <Show when={form.isDirty}>
          <div class="my-5 rounded-sm border border-amber-100 bg-amber-50 p-3 text-amber-800">
            There are unsaved changes!
          </div>
        </Show>
        <div>
          <label class="block" for="name">
            Name:
          </label>
          <input
            type="text"
            value={form.data.name}
            onInput={(e) => form.setData('name', e.currentTarget.value)}
            id="name"
            class="mt-1 w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 shadow-xs"
          />
          <Show when={form.errors.name}>
            <div class="mt-2 text-sm text-red-600">{form.errors.name}</div>
          </Show>
        </div>
        <div>
          <label class="block" for="company">
            Company:
          </label>
          <input
            type="text"
            value={form.data.company}
            onInput={(e) => form.setData('company', e.currentTarget.value)}
            id="company"
            class="mt-1 w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 shadow-xs"
          />
          <Show when={form.errors.company}>
            <div class="mt-2 text-sm text-red-600">{form.errors.company}</div>
          </Show>
        </div>
        <div>
          <label class="block" for="role">
            Role:
          </label>
          <select
            value={form.data.role}
            onChange={(e) => form.setData('role', e.currentTarget.value)}
            id="role"
            class="mt-1 w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 shadow-xs"
          >
            <option value=""></option>
            <option value="User">User</option>
            <option value="Admin">Admin</option>
            <option value="Super">Super</option>
          </select>
          <Show when={form.errors.role}>
            <div class="mt-2 text-sm text-red-600">{form.errors.role}</div>
          </Show>
        </div>
        <div class="flex gap-4">
          <button type="submit" disabled={form.processing} class="rounded-sm bg-slate-800 px-6 py-2 text-white">
            Submit
          </button>
          <button type="button" onClick={() => form.reset()}>
            Reset
          </button>
        </div>
      </form>
    </>
  )
}

export default Form
