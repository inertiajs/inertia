import type { InfiniteScrollRef } from '@inertiajs/core'
import { InfiniteScroll } from '@inertiajs/solid'
import { createEffect, createSignal, For } from 'solid-js'
import UserCard, { type User } from './UserCard'

export default (props: { users: { data: User[] } }) => {
  const [infRef, setInfRef] = createSignal<InfiniteScrollRef | null>(null)
  const [hasPrevious, setHasMoreBefore] = createSignal(false)
  const [hasNext, setHasMoreAfter] = createSignal(false)

  const updateStates = () => {
    const ref = infRef()
    setHasMoreBefore(ref?.hasPrevious() || false)
    setHasMoreAfter(ref?.hasNext() || false)
  }

  const fetchNext = () => {
    const ref = infRef()
    if (ref) {
      ref.fetchNext({ onFinish: updateStates })
    }
  }

  const fetchPrevious = () => {
    const ref = infRef()
    if (ref) {
      ref.fetchPrevious({ onFinish: updateStates })
    }
  }

  createEffect(
    () => ({ ref: infRef(), users: props.users.data }),
    () => {
      updateStates()
      queueMicrotask(updateStates)
    },
  )

  return (
    <div>
      <h1>Programmatic Ref Test</h1>

      <div style={{ 'margin-bottom': '20px' }}>
        <p>Has more previous items: {hasPrevious().toString()}</p>
        <p>Has more next items: {hasNext().toString()}</p>

        <div style={{ display: 'flex', gap: '10px', margin: '10px 0' }}>
          <button onClick={fetchPrevious}>Load Previous (Ref)</button>
          <button onClick={fetchNext}>Load Next (Ref)</button>
        </div>
      </div>

      <InfiniteScroll
        ref={(el) => setInfRef(el)}
        data="users"
        style={{ display: 'grid', gap: '20px' }}
        manual
        loading={() => <div style={{ 'text-align': 'center', padding: '20px' }}>Loading...</div>}
      >
        <For each={props.users.data}>{(user) => <UserCard user={user} />}</For>
      </InfiniteScroll>

      <p>Total items on page: {props.users.data.length}</p>
    </div>
  )
}
