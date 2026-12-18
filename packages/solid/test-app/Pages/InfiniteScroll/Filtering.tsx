import { InfiniteScroll, Link, useForm } from '@inertiajs/solid'
import { type JSX } from '@solidjs/web'
import { debounce } from 'es-toolkit'
import { createEffect, untrack, For } from 'solid-js'
import UserCard, { type User } from './UserCard'

interface Props {
  users: { data: User[] }
  preserveState: boolean
  filter?: string
  search?: string
}

export default (props: Props) => {
  const form = useForm({
    filter: undefined,
    page: undefined,
    search: untrack(() => props.search),
  })

  const debouncedSearch = debounce(() => {
    form.get(
      '',
      props.preserveState
        ? {
            preserveState: true,
            replace: true,
            only: ['users', 'search', 'filter'],
            reset: ['users'],
          }
        : {
            replace: true,
          },
    )
  }, 250)

  createEffect(
    () => ({ formSearch: form.data.search, propSearch: props.search }),
    ({ formSearch, propSearch }) => {
      if (formSearch !== propSearch) {
        debouncedSearch()
      }

      return () => {
        debouncedSearch.cancel?.()
      }
    },
  )

  const handleSearchChange: JSX.EventHandler<HTMLInputElement, InputEvent> = (e) => {
    form.setData('search', e.currentTarget.value)
  }

  return (
    <div>
      <div style={{ 'margin-bottom': '20px', display: 'flex', gap: '10px' }}>
        <Link href="">No Filter</Link>
        <Link href="?filter=a-m">A-M</Link>
        <Link href="?filter=n-z">N-Z</Link>
        <div>Current filter: {props.filter || 'none'}</div>
        <div>Current search: {props.search || 'none'}</div>
        <input value={form.data.search || ''} onInput={handleSearchChange} placeholder="Search..." />
      </div>

      <InfiniteScroll
        data="users"
        style={{ display: 'grid', gap: '20px' }}
        loading={() => <div style={{ 'text-align': 'center', padding: '20px' }}>Loading...</div>}
      >
        <For each={props.users.data}>{(user) => <UserCard user={user} />}</For>
      </InfiniteScroll>

      <div style={{ 'margin-top': '20px', display: 'flex', gap: '10px' }}>
        <Link href="">No Filter</Link>
        <Link href="?filter=a-m">A-M</Link>
        <Link href="?filter=n-z">N-Z</Link>
        <div>Current filter: {props.filter || 'none'}</div>
        <div>Current search: {props.search || 'none'}</div>
        <input value={form.data.search || ''} onInput={handleSearchChange} placeholder="Search..." />
      </div>
    </div>
  )
}
