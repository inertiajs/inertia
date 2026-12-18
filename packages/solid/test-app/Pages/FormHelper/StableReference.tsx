import { useForm } from '@inertiajs/solid'
import { onSettled, Show } from 'solid-js'

export default () => {
  const form = useForm({ name: '' })
  let renderCount = 0

  renderCount++

  const submitForm = () => {
    form.post('/form-helper/stable-reference', {
      preserveState: true,
    })
  }

  onSettled(() => {
    submitForm()
  })

  return (
    <div>
      <h1>useForm Stable Reference Test</h1>
      <div id="render-count">Render count: {renderCount}</div>
      <Show when={form.recentlySuccessful}>
        <div id="recently-successful">Recently successful</div>
      </Show>
      <Show when={form.wasSuccessful}>
        <div id="was-successful">Was successful</div>
      </Show>
    </div>
  )
}
