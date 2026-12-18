import { interceptors } from '@inertiajs/core'
import { Deferred, Link } from '@inertiajs/solid'
import { createEffect, Show } from 'solid-js'

export default (props: { page: string; comments?: string }) => {
  createEffect(
    () => props.page,
    (page) => {
      if (page !== 'post') {
        return
      }

      return interceptors.onVisitResponse(async (visit, response) => {
        if (visit.deferredProps) {
          await new Promise<void>((resolve) => (window.releaseHeldResponse = resolve))
        }

        return response
      })
    },
  )

  return (
    <>
      <div>This is the {props.page} page.</div>

      <Link href="/history/held-deferred/post">Open the post</Link>
      <button onClick={() => window.releaseHeldResponse?.()}>Release held response</button>

      <Show when={props.page === 'post'}>
        <Deferred data="comments" fallback={<div>Loading comments...</div>}>
          <div>{props.comments}</div>
        </Deferred>
      </Show>
    </>
  )
}
