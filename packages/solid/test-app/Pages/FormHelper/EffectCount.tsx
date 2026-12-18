import { useForm } from '@inertiajs/solid'
import { createEffect, createSignal } from 'solid-js'

export default () => {
  const [count, setCount] = createSignal(0)
  const [effectCount, setEffectCount] = createSignal(0)
  const form = useForm({ count: 0, foo: 'bar' })

  createEffect(
    () => count(),
    (currentCount) => {
      form.setData('count', currentCount)
      form.setDefaults()
      setEffectCount((e) => e + 1)
    },
  )

  return (
    <div>
      <p id="data-count">Count: {count()}</p>
      <button onClick={() => setCount(count() + 1)}>Increment</button>
      <p id="form-data">Form data: {JSON.stringify(form.data)}</p>
      <button onClick={() => form.reset()}>Reset</button>
      <p id="effect-count">Effect count: {effectCount()}</p>
    </div>
  )
}
