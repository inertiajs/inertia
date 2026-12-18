import { Head } from '@inertiajs/solid'
import Layout from './Layout'

export default function Fourth(props: { foo: string; bar: string; baz4: string; qux?: string }) {
  return (
    <>
      <Head title="Once Props: Fourth Page" />
      <h1 class="text-3xl">Once Props: Fourth Page</h1>
      <p>Foo: {props.foo}</p>
      <p>Bar: {props.bar}</p>
      <p>Baz: {props.baz4}</p>
      <p>Qux: {props.qux ?? 'Loading...'}</p>
    </>
  )
}

Fourth.layout = Layout
