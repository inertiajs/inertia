import { Deferred, router, usePage } from '@inertiajs/solid'

const FooTimestamp = () => {
  const page = usePage<{ foo?: { timestamp: string } }>()

  return <div id="foo-timestamp">{page.props.foo?.timestamp}</div>
}

const BarTimestamp = () => {
  const page = usePage<{ bar?: { timestamp: string } }>()

  return <div id="bar-timestamp">{page.props.bar?.timestamp}</div>
}

const PartialReloads = () => {
  const reloadOnlyFoo = () => {
    router.reload({
      only: ['foo'],
    })
  }

  const reloadOnlyBar = () => {
    router.reload({
      only: ['bar'],
    })
  }

  const reloadBoth = () => {
    router.reload({
      only: ['foo', 'bar'],
    })
  }

  return (
    <>
      <Deferred data="foo" fallback={<div>Loading foo...</div>}>
        <FooTimestamp />
      </Deferred>

      <Deferred data="bar" fallback={<div>Loading bar...</div>}>
        <BarTimestamp />
      </Deferred>

      <button onClick={reloadOnlyFoo}>Reload foo only</button>
      <button onClick={reloadOnlyBar}>Reload bar only</button>
      <button onClick={reloadBoth}>Reload both</button>
    </>
  )
}

export default PartialReloads
