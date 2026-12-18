import { useForm, usePage, WhenVisible } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default (props: { foo?: string }) => {
  const page = usePage<{ errors?: { name?: string } }>()
  const form = useForm({ name: '' })

  const submit = () => {
    form.post('/when-visible/preserve-errors')
  }

  return (
    <>
      <Show when={page.props.errors?.name}>
        <p id="page-error">{page.props.errors!.name}</p>
      </Show>
      <Show when={form.errors.name}>
        <p id="form-error">{form.errors.name}</p>
      </Show>

      <button type="button" onClick={submit}>
        Submit
      </button>

      <div style={{ height: '2000px' }}></div>

      <WhenVisible data="foo" fallback={<div id="loading">Loading foo...</div>}>
        <div id="foo">Foo: {props.foo}</div>
      </WhenVisible>
    </>
  )
}
