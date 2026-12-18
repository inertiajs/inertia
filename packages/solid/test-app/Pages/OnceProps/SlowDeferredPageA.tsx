import { Deferred, Link, usePage } from '@inertiajs/solid'

const Foo = () => {
  const page = usePage<{ foo?: string }>()

  return <>{page.props.foo}</>
}

export default (props: { bar: string }) => {
  return (
    <>
      <Deferred data="foo" fallback={<div id="foo-loading">Loading foo...</div>}>
        <p id="foo">
          Foo: <Foo />
        </p>
      </Deferred>

      <p id="bar">Bar: {props.bar}</p>

      <Link href="/once-props/slow-deferred/b">Go to Page B</Link>
    </>
  )
}
