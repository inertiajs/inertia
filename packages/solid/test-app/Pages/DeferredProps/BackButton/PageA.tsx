import { Deferred, Link, usePage } from '@inertiajs/solid'

const FastProp = () => {
  const page = usePage<{ fastProp?: string }>()

  return <>{page.props.fastProp}</>
}

const SlowProp = () => {
  const page = usePage<{ slowProp?: string }>()

  return <>{page.props.slowProp}</>
}

export default () => {
  return (
    <>
      <Deferred data="fastProp" fallback={<div>Loading fast prop...</div>}>
        <FastProp />
      </Deferred>

      <Deferred data="slowProp" fallback={<div>Loading slow prop...</div>}>
        <SlowProp />
      </Deferred>

      <Link href="/deferred-props/back-button/b">Go to Page B</Link>
    </>
  )
}
