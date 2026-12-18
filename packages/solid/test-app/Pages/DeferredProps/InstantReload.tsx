import { Deferred, router } from '@inertiajs/solid'
import { onSettled } from 'solid-js'

export default (props: { foo?: { text: string }; bar?: { text: string } }) => {
  onSettled(() => {
    router.reload({
      only: ['foo'],
    })
  })

  return (
    <>
      <Deferred data="foo" fallback={<div>Loading foo...</div>}>
        <div>{props.foo?.text}</div>
      </Deferred>

      <Deferred data="bar" fallback={<div>Loading bar...</div>}>
        <div>{props.bar?.text}</div>
      </Deferred>
    </>
  )
}
