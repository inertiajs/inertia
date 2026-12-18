import { InfiniteScroll, useForm } from '@inertiajs/solid'
import { type JSX } from '@solidjs/web'
import { debounce } from 'es-toolkit'
import { createEffect, untrack, For } from 'solid-js'
import UserCard, { type User } from './UserCard'

export default (props: { users: { data: User[] }; search?: string }) => {
  const form = useForm({
    search: untrack(() => props.search),
  })

  const debouncedSearch = debounce(() => {
    form.get('', {
      preserveState: true,
      replace: true,
      only: ['users', 'search'],
      reset: ['users'],
    })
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
        <div>Current search: {props.search || 'none'}</div>
        <input value={form.data.search || ''} onInput={handleSearchChange} placeholder="Search..." />
      </div>

      <InfiniteScroll
        data="users"
        buffer={2000}
        style={{ display: 'grid', gap: '20px' }}
        loading={() => <div style={{ 'text-align': 'center', padding: '20px' }}>Loading...</div>}
      >
        <For each={props.users.data}>{(user) => <UserCard user={user} />}</For>
      </InfiniteScroll>
    </div>
  )
}
