import { Head } from '@inertiajs/solid'
import Layout from './Layout'

export default function Third(props: { foo: string; bar: string; baz3: string; qux?: string }) {
  return (
    <>
      <Head title="Once Props: Third Page" />
      <h1 class="text-3xl">Once Props: Third Page</h1>
      <p>Foo: {props.foo}</p>
      <p>Bar: {props.bar}</p>
      <p>Baz: {props.baz3}</p>
      <p>Qux: {props.qux ?? 'Loading...'}</p>
    </>
  )
}

Third.layout = Layout
