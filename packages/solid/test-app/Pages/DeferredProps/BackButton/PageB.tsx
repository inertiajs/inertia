import { Deferred, Link, usePage } from '@inertiajs/solid'

const Data = () => {
  const page = usePage<{ data?: string }>()

  return <>{page.props.data}</>
}

export default () => {
  return (
    <>
      <Deferred data="data" fallback={<div>Loading data...</div>}>
        <Data />
      </Deferred>

      <Link href="/deferred-props/back-button/a">Go to Page A</Link>
    </>
  )
}
