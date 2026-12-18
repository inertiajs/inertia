import { Head, Link, router } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default (props: { foo: string; next: string }) => {
  const override = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('override')

  const replaceHead = () => {
    router.replaceProp('head', [
      '<title data-inertia="title">Replaced Head</title>',
      '<meta data-inertia="description" name="description" content="Replaced description">',
    ])
  }

  return (
    <div>
      <Show when={override}>
        <Head>
          <meta head-key="description" name="description" content="Page override" />
        </Head>
      </Show>
      <h1>Server Head</h1>
      <p id="foo">{props.foo}</p>
      <button onClick={() => router.reload({ only: ['foo'] })}>Reload foo</button>
      <button onClick={replaceHead}>Replace head client-side</button>
      <Link href={props.next}>Next server head page</Link>
    </div>
  )
}
