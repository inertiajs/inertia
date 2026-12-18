import { Link, router } from '@inertiajs/solid'
import type { JSX } from '@solidjs/web'
import MainLayout from '../../Components/Layout'

export default function Layout(props: { children?: JSX.Element }) {
  return (
    <MainLayout>
      {props.children}
      <Link href="/once/1" class="text-blue-500 underline">
        Go to First Page
      </Link>
      <Link href="/once/2" class="ml-4 text-blue-500 underline">
        Go to Second Page
      </Link>
      <Link href="/once/3" class="ml-4 text-blue-500 underline">
        Go to Third Page
      </Link>
      <Link href="/once/4" class="ml-4 text-blue-500 underline" prefetch="mount">
        Go to Fourth Page
      </Link>
      <button onClick={() => router.reload({ only: ['foo'] })} class="ml-4 text-blue-500 underline">
        Reload Foo
      </button>
      <button onClick={() => router.reload({ only: ['bar'] })} class="ml-4 text-blue-500 underline">
        Reload Bar
      </button>
      <button
        onClick={() => router.reload({ only: ['baz1', 'baz2', 'baz3', 'baz4'] })}
        class="ml-4 text-blue-500 underline"
      >
        Reload Baz
      </button>
      <button onClick={() => router.reload({ only: ['qux'] })} class="ml-4 text-blue-500 underline">
        Reload Qux
      </button>
    </MainLayout>
  )
}
