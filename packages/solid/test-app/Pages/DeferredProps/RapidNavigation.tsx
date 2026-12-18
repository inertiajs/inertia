import { Deferred, Link, router, usePage } from '@inertiajs/solid'
import { createSignal } from 'solid-js'

const Users = () => {
  const page = usePage<{ users?: { text: string } }>()
  return <div>{page.props.users?.text}</div>
}

const Stats = () => {
  const page = usePage<{ stats?: { text: string } }>()
  return <div>{page.props.stats?.text}</div>
}

const Activity = () => {
  const page = usePage<{ activity?: { text: string } }>()
  return <div>{page.props.activity?.text}</div>
}

export default () => {
  const page = usePage<{ id: string }>()
  const [reloadStatus, setReloadStatus] = createSignal('idle')

  const reloadUsersAndPush = () => {
    router.reload({
      only: ['users'],
      onSuccess: () => setReloadStatus('succeeded'),
      onCancel: () => setReloadStatus('cancelled'),
    })

    router.push({ url: '/deferred-props/rapid-navigation/b', preserveState: true })
  }

  return (
    <>
      <div>Page: {page.props.id}</div>

      <Deferred data="users" fallback={<div>Loading users...</div>}>
        <Users />
      </Deferred>

      <Deferred data="stats" fallback={<div>Loading stats...</div>}>
        <Stats />
      </Deferred>

      <Deferred data="activity" fallback={<div>Loading activity...</div>}>
        <Activity />
      </Deferred>

      <Link href="/deferred-props/rapid-navigation/a">Page A</Link>
      <Link href="/deferred-props/rapid-navigation/b">Page B</Link>
      <Link href="/deferred-props/rapid-navigation/c">Page C</Link>
      <Link href="/deferred-props/page-1">Navigate Away</Link>

      <button
        onClick={() => {
          const shouldNavigate = confirm('Navigate away?')
          if (shouldNavigate) {
            router.visit('/deferred-props/page-2')
          }
        }}
      >
        Navigate with onBefore
      </button>

      <button onClick={() => router.reload()}>Plain reload</button>

      <button onClick={() => router.visit(`/deferred-props/rapid-navigation/${page.props.id}?foo=bar`)}>
        Add query param
      </button>

      <button onClick={() => router.prefetch('/deferred-props/page-1')}>Prefetch Page 1</button>

      <button onClick={() => router.push({ url: '/deferred-props/rapid-navigation/b' })}>Push Page B</button>

      <button onClick={reloadUsersAndPush}>Reload users and push Page B</button>

      <div>Reload: {reloadStatus()}</div>
    </>
  )
}
