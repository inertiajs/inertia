import { Deferred, useForm, usePage } from '@inertiajs/solid'
import { Show } from 'solid-js'

const Foo = () => {
  const page = usePage<{ foo?: { text: string } }>()

  return <div id="foo">{page.props.foo?.text}</div>
}

export default () => {
  const page = usePage<{ errors: { name?: string } }>()
  const form = useForm({
    name: '',
  })

  const submit = () => {
    form.post('/deferred-props/with-errors')
  }

  return (
    <>
      <Deferred data="foo" fallback={<div>Loading foo...</div>}>
        <Foo />
      </Deferred>

      <Show when={page.props.errors?.name}>
        <p id="page-error">{page.props.errors?.name}</p>
      </Show>
      <Show when={form.errors.name}>
        <p id="form-error">{form.errors.name}</p>
      </Show>

      <button type="button" onClick={submit}>
        Submit
      </button>
    </>
  )
}
