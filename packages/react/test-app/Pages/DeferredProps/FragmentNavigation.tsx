import { Deferred, usePage } from '@inertiajs/react'

export default ({ comments }: { comments?: string }) => {
  const { url } = usePage()

  return (
    <>
      <div id="page-url">{url}</div>

      <Deferred data="comments" fallback={<div>Loading comments...</div>}>
        <div>{comments}</div>
      </Deferred>
    </>
  )
}
