import { InfiniteScroll } from '@inertiajs/solid'
import { For, Show } from 'solid-js'
import type { User } from './UserCard'

export default (props: { users: { data: User[] } }) => {
  return (
    <div style={{ padding: '20px' }}>
      <h1>Custom Triggers with Selectors Test</h1>

      <InfiniteScroll data="users" itemsElement="#table-body" startElement="#table-header" endElement="#table-footer">
        {(slot) => (
          <>
            <div
              style={{
                height: '300px',
                width: '100%',
                'text-align': 'center',
                'line-height': '300px',
                border: '1px solid #ccc',
              }}
            >
              Spacer
            </div>

            <table style={{ width: '100%', 'border-collapse': 'collapse' }}>
              <thead id="table-header" style={{ padding: '12px' }}>
                <tr>
                  <th style={{ padding: '12px', border: '1px solid #ccc' }}>ID</th>
                  <th style={{ padding: '12px', border: '1px solid #ccc' }}>Name</th>
                </tr>
              </thead>

              <tbody id="table-body">
                <For each={props.users.data}>
                  {(user) => (
                    <tr data-user-id={user.id}>
                      <td style={{ padding: '80px 12px', border: '1px solid #ccc' }}>{user.id}</td>
                      <td style={{ padding: '80px 12px', border: '1px solid #ccc' }}>{user.name}</td>
                    </tr>
                  )}
                </For>

                <Show when={slot.loadingPrevious || slot.loadingNext}>
                  <tr>
                    <td colspan={2} style={{ padding: '12px', border: '1px solid #ccc', 'text-align': 'center' }}>
                      Loading...
                    </td>
                  </tr>
                </Show>
              </tbody>

              <tfoot id="table-footer" style={{ padding: '12px' }}>
                <tr>
                  <td colspan={2} style={{ padding: '12px', border: '1px solid #ccc', 'text-align': 'center' }}>
                    Table Footer - Triggers when this comes into view
                  </td>
                </tr>
              </tfoot>
            </table>

            <div
              style={{
                height: '300px',
                width: '100%',
                'text-align': 'center',
                'line-height': '300px',
                border: '1px solid #ccc',
              }}
            >
              Spacer
            </div>
          </>
        )}
      </InfiniteScroll>
    </div>
  )
}
