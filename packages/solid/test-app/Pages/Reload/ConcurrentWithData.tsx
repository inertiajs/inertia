import { router, usePage } from '@inertiajs/solid'

export default () => {
  const page = usePage<{ foo?: string; bar?: string; timeframe?: string }>()

  function reloadBothPropsWithData() {
    router.reload({ only: ['foo'], data: { timeframe: 'week' } })
    setTimeout(() => router.reload({ only: ['bar'], data: { timeframe: 'week' } }), 50)
  }

  return (
    <div>
      <div id="foo">Foo: {page.props.foo}</div>
      <div id="bar">Bar: {page.props.bar}</div>
      <div id="timeframe">Timeframe: {page.props.timeframe}</div>

      <button onClick={reloadBothPropsWithData}>Reload both props with data</button>
    </div>
  )
}
