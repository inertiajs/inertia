import { Link, router } from '@inertiajs/solid'
import { onSettled } from 'solid-js'

export default () => {
  onSettled(() => {
    router.on('navigate', (event) => {
      console.log(String(event.detail.cached))
    })
  })

  return (
    <>
      <Link href="/prefetch/navigate-event/cached" prefetch="mount">
        Prefetched Link
      </Link>
      <Link href="/prefetch/navigate-event/fresh">Regular Link</Link>
    </>
  )
}
