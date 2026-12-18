import { Deferred, Link, usePage } from '@inertiajs/solid'

const Foo = () => {
  const page = usePage<{ foo?: { text: string } }>()

  return <>{page.props.foo?.text}</>
}

export default (props: { bar: string }) => {
  return (
    <>
      <Deferred data="foo" fallback={<div>Loading foo...</div>}>
        <p id="foo">
          Foo: <Foo />
        </p>
      </Deferred>

      <p id="bar">Bar: {props.bar}</p>

      <Link href="/once-props/deferred/b">Go to Deferred Page B</Link>
      <Link href="/once-props/deferred/c" prefetch="mount">
        Go to Deferred Page C
      </Link>
    </>
  )
}
