import { Link } from '@inertiajs/solid'
import { createEffect } from 'solid-js'

export default (props: { foo?: number; bar: number; baz: number; headers: Record<string, string> }) => {
  const foo = () => props.foo ?? 0

  createEffect(
    () => ({ foo: foo(), bar: props.bar, baz: props.baz, headers: props.headers }),
    (nextProps) => {
      if (typeof window !== 'undefined') {
        window._inertia_props = nextProps
      }
    },
  )

  return (
    <div>
      <span class="text">This is the links page that demonstrates partial reloads</span>
      <span class="foo-text">Foo is now {foo()}</span>
      <span class="bar-text">Bar is now {props.bar}</span>
      <span class="baz-text">Baz is now {props.baz}</span>
      <pre class="headers">{JSON.stringify(props.headers, null, 2)}</pre>

      <Link href="/links/partial-reloads" data={{ foo: foo() }} class="all">
        Update All
      </Link>
      <Link href="/links/partial-reloads" only={['headers', 'foo', 'bar']} data={{ foo: foo() }} class="foo-bar">
        Only foo + bar
      </Link>
      <Link href="/links/partial-reloads" only={['headers', 'baz']} data={{ foo: foo() }} class="baz">
        Only baz
      </Link>
      <Link href="/links/partial-reloads" except={['foo', 'bar']} data={{ foo: foo() }} class="except-foo-bar">
        Except foo + bar
      </Link>
      <Link href="/links/partial-reloads" except={['baz']} data={{ foo: foo() }} class="except-baz">
        Except baz
      </Link>
    </div>
  )
}
