import { InfiniteScroll, useForm } from '@inertiajs/solid'
import { type JSX } from '@solidjs/web'
import { debounce } from 'es-toolkit'
import { createEffect, untrack, For } from 'solid-js'
import UserCard, { type User } from './UserCard'

interface Props {
  users: { data: User[] }
  search?: string
}

export default (props: Props) => {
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
        style={{ display: 'grid', gap: '20px' }}
        manual
        previous={(slot) => (
          <>
            <p>Has more previous items: {slot.hasMore.toString()}</p>
            <button onClick={() => slot.fetch()}>
              {slot.loading ? 'Loading previous items...' : 'Load previous items'}
            </button>
          </>
        )}
        next={(slot) => (
          <>
            <p>Has more next items: {slot.hasMore.toString()}</p>
            <button onClick={() => slot.fetch()}>{slot.loading ? 'Loading next items...' : 'Load next items'}</button>
          </>
        )}
      >
        <For each={props.users.data}>{(user) => <UserCard user={user} />}</For>
      </InfiniteScroll>
    </div>
  )
}
