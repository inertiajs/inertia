import { router, usePage } from '@inertiajs/solid'
import { createEffect, createSignal } from 'solid-js'
import PreserveEqualPropsLayout from '@/Layouts/PreserveEqualPropsLayout'

const Reload = (props: { file: { url: string; pages: number }; tick: number }) => {
  const page = usePage<{ file: { url: string; pages: number } }>()
  const [effectCount, setEffectCount] = createSignal(0)
  const [storeEffectCount, setStoreEffectCount] = createSignal(0)

  createEffect(
    () => props.file.url,
    () => {
      setEffectCount((count) => count + 1)
    },
  )

  createEffect(
    () => page.props.file.url,
    () => {
      setStoreEffectCount((count) => count + 1)
    },
  )

  return (
    <div>
      <p id="file">File: {props.file.url}</p>
      <p id="tick">Tick: {props.tick}</p>
      <p id="flash">Flash: {JSON.stringify(page.flash)}</p>
      <p id="effect-count">Effect count: {effectCount()}</p>
      <p id="store-effect-count">Store effect count: {storeEffectCount()}</p>

      <button onClick={() => router.reload({ only: ['tick'], data: { tick: props.tick + 1 } })}>
        Reload tick only
      </button>
      <button onClick={() => router.reload({ data: { tick: props.tick + 1 } })}>Reload all props</button>
      <button onClick={() => router.flash({ message: 'Saved' })}>Set flash</button>
      <button onClick={() => router.reload({ data: { tick: props.tick + 1, file: 'other' } })}>Change file</button>
    </div>
  )
}

Reload.layout = PreserveEqualPropsLayout

export default Reload
