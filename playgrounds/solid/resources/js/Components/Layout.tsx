import { Link, usePage } from '@inertiajs/solid'
import type { JSX } from '@solidjs/web'

export default function Layout(props: { children?: JSX.Element; padding?: boolean }) {
  const page = usePage()

  return (
    <>
      <nav class="flex items-center space-x-6 overflow-scroll bg-slate-800 px-10 py-6 text-white">
        <div class="rounded-lg bg-slate-700 px-4 py-1">{page.props.appName}</div>
        <Link href="/" class="hover:underline" prefetch>
          Home
        </Link>
        <Link href="/users" class="hover:underline" prefetch="hover" cacheFor={6000}>
          Users
        </Link>
        <Link href="/article" class="hover:underline" prefetch="mount" cacheFor="10s">
          Article
        </Link>
        <Link href="/form" class="hover:underline" prefetch={['mount', 'click']} cacheFor="1m">
          useForm
        </Link>
        <Link href="/form-component" class="hover:underline">
          {'<Form>'}
        </Link>
        <Link href="/form-component/precognition" class="hover:underline">
          Precognition
        </Link>
        <Link href="/async" class="hover:underline">
          Async
        </Link>
        <Link href="/defer" class="hover:underline">
          Defer
        </Link>
        <Link href="/poll" class="hover:underline">
          Poll
        </Link>
        <Link href="/live" class="hover:underline">
          Live
        </Link>
        <Link href="/photo-grid" class="hover:underline">
          Photo Grid
        </Link>
        <Link href="/photo-grid/horizontal" class="hover:underline">
          Photo Row
        </Link>
        <Link href="/data-table" class="hover:underline">
          Table
        </Link>
        <Link href="/once/1" class="hover:underline">
          Once
        </Link>
        <Link href="/optimistic" class="hover:underline">
          Optimistic
        </Link>
        <Link href="/flash" class="hover:underline">
          Flash
        </Link>
        <Link href="/big-integers" class="hover:underline">
          Big Integers
        </Link>
        <Link href="/error/404" class="hover:underline">
          Errors
        </Link>
        <Link href="/ssr-debug" class="hover:underline">
          SSR Debug
        </Link>
        <Link href="/logout" method="post" class="hover:underline">
          Logout
        </Link>
      </nav>
      <main class={(props.padding ?? true) ? 'px-10 py-8' : ''}>{props.children}</main>
    </>
  )
}
