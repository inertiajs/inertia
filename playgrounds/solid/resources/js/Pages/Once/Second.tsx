import { Head } from '@inertiajs/solid'
import Layout from './Layout'

export default function Second(props: { foo: string; bar: string; baz2: string; qux?: string }) {
  return (
    <>
      <Head title="Once Props: Second Page" />
      <h1 class="text-3xl">Once Props: Second Page</h1>
      <p>Foo: {props.foo}</p>
      <p>Bar: {props.bar}</p>
      <p>Baz: {props.baz2}</p>
      <p>Qux: {props.qux ?? 'Loading...'}</p>
    </>
  )
}

Second.layout = Layout
