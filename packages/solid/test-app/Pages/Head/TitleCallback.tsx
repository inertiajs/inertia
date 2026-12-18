import { Head, Link, router } from '@inertiajs/solid'

export default (props: { titleSuffix?: string }) => {
  return (
    <>
      <Head title="Callback Page" />

      <h1>Title Callback Page</h1>

      <Link href="/head/reactive">Go to reactive</Link>

      <button onClick={() => router.replaceProp('titleSuffix', 'replaced')}>Replace prop</button>

      <p>Current suffix: {props.titleSuffix ?? 'none'}</p>
    </>
  )
}
