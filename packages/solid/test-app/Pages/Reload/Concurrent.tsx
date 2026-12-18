import { router, usePage } from '@inertiajs/solid'

export default () => {
  const page = usePage<{ foo?: string; bar?: string }>()

  function reloadBothProps() {
    router.reload({ only: ['foo'] })
    setTimeout(() => router.reload({ only: ['bar'] }), 50)
  }

  return (
    <div>
      <div id="foo">Foo: {page.props.foo}</div>
      <div id="bar">Bar: {page.props.bar}</div>

      <button onClick={reloadBothProps}>Reload both props</button>
    </div>
  )
}
