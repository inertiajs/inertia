import { Head } from '@inertiajs/solid'
import { For } from 'solid-js'

interface UserItem {
  id: number
  name: string
  email: string
}

const Users = (props: { users: UserItem[] }) => {
  return (
    <>
      <Head title="Users" />
      <h1 class="text-3xl">Users</h1>
      <div class="mt-6 w-full max-w-2xl overflow-hidden rounded-sm border border-gray-200 shadow-xs">
        <table class="w-full text-left">
          <thead>
            <tr>
              <th class="px-4 py-2">Id</th>
              <th class="px-4 py-2">Name</th>
              <th class="px-4 py-2">Email</th>
            </tr>
          </thead>
          <tbody>
            <For each={props.users}>
              {(user) => (
                <tr class="border-t border-gray-200">
                  <td class="px-4 py-2">{user.id}</td>
                  <td class="px-4 py-2">{user.name}</td>
                  <td class="px-4 py-2">{user.email}</td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </>
  )
}

export default Users
