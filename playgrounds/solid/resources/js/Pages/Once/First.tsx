import { Head } from '@inertiajs/solid'
import Layout from './Layout'

export default function First(props: { foo: string; bar: string; baz1: string; qux?: string }) {
  return (
    <>
      <Head title="Once Props: First Page" />
      <h1 class="text-3xl">Once Props: First Page</h1>
      <p>Foo: {props.foo}</p>
      <p>Bar: {props.bar}</p>
      <p>Baz: {props.baz1}</p>
      <p>Qux: {props.qux ?? 'Loading...'}</p>
    </>
  )
}

First.layout = Layout
