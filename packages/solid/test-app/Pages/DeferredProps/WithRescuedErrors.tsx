import { Deferred, router, usePage } from '@inertiajs/solid'

const Foo = () => {
  const page = usePage<{ foo?: { text: string } | null }>()

  return <div id="foo">{page.props.foo?.text}</div>
}

export default () => {
  const retry = () => {
    router.reload({ only: ['foo'], headers: { 'X-Test-Retry': 'true' } })
  }

  return (
    <>
      <Deferred
        data="foo"
        fallback={<div>Loading foo...</div>}
        rescue={(slot) => (
          <>
            <div id="foo-error">Unable to load foo.</div>
            <span id="reloading">{String(slot.reloading)}</span>
          </>
        )}
      >
        <Foo />
      </Deferred>

      <button type="button" onClick={retry}>
        Retry
      </button>
    </>
  )
}
