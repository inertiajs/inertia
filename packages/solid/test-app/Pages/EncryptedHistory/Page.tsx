import { Link } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default (props: { title: string; token?: string }) => {
  return (
    <>
      <Link href="/encrypted-history/public">Public page</Link>
      <Link href="/encrypted-history/private">Private page</Link>
      <Link href="/encrypted-history/logout">Log out</Link>

      <h1>{props.title}</h1>

      <Show when={props.token}>
        <div>
          Token: <span id="token">{props.token}</span>
        </div>
      </Show>
    </>
  )
}
