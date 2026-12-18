import { Deferred, usePage } from '@inertiajs/solid'

const Alpha = () => {
  const page = usePage<{ alpha?: string }>()

  return <>{page.props.alpha}</>
}

const Beta = () => {
  const page = usePage<{ beta?: string }>()

  return <>{page.props.beta}</>
}

export default () => {
  return (
    <>
      <Deferred data="alpha" fallback={<div>Loading alpha...</div>}>
        <Alpha />
      </Deferred>

      <Deferred data="beta" fallback={<div>Loading beta...</div>}>
        <Beta />
      </Deferred>
    </>
  )
}
