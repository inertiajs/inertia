import { useHttp } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

interface UserResponse {
  success: boolean
  id: number
  user: {
    name: string
    email: string
  }
}

interface SearchResponse {
  method: string
  name: string
  query: Record<string, string>
}

export default () => {
  const updateUser = useHttp<{ name: string; email: string }, UserResponse>({
    name: '',
    email: '',
  })

  const searchUsers = useHttp<{ name: string }, SearchResponse>({
    name: '',
  })

  const [lastPutResponse, setLastPutResponse] = createSignal<UserResponse | null>(null)
  const [lastPatchResponse, setLastPatchResponse] = createSignal<UserResponse | null>(null)
  const [lastQueryResponse, setLastQueryResponse] = createSignal<SearchResponse | null>(null)

  const performPut = async () => {
    try {
      const result = await updateUser.put('/api/users/1')
      setLastPutResponse(result)
    } catch (e) {
      console.error('PUT failed:', e)
    }
  }

  const performPatch = async () => {
    try {
      const result = await updateUser.patch('/api/users/1')
      setLastPatchResponse(result)
    } catch (e) {
      console.error('PATCH failed:', e)
    }
  }

  const performQuery = async () => {
    try {
      const result = await searchUsers.query('/api/users/search')
      setLastQueryResponse(result)
    } catch (e) {
      console.error('QUERY failed:', e)
    }
  }

  return (
    <div>
      <h1>useHttp Methods Test</h1>

      {/* PUT Request Test */}
      <section id="put-test">
        <h2>PUT Request</h2>
        <label>
          Name
          <input
            type="text"
            id="put-name"
            value={updateUser.data.name}
            onInput={(e) => updateUser.setData('name', e.currentTarget.value)}
          />
        </label>
        <label>
          Email
          <input
            type="email"
            id="put-email"
            value={updateUser.data.email}
            onInput={(e) => updateUser.setData('email', e.currentTarget.value)}
          />
        </label>
        <button onClick={performPut} id="put-button">
          Update User (PUT)
        </button>
        <Show when={updateUser.processing}>
          <div id="put-processing">Updating...</div>
        </Show>
        <Show when={lastPutResponse()}>
          {(response) => (
            <div id="put-result">
              PUT Success - ID: {response().id}, Name: {response().user.name}, Email: {response().user.email}
            </div>
          )}
        </Show>
      </section>

      {/* PATCH Request Test */}
      <section id="patch-test">
        <h2>PATCH Request</h2>
        <button onClick={performPatch} id="patch-button">
          Update User (PATCH)
        </button>
        <Show when={lastPatchResponse()}>
          {(response) => (
            <div id="patch-result">
              PATCH Success - ID: {response().id}, Name: {response().user.name}, Email: {response().user.email}
            </div>
          )}
        </Show>
      </section>

      {/* QUERY Request Test */}
      <section id="query-test">
        <h2>QUERY Request</h2>
        <label>
          Name
          <input
            type="text"
            id="query-name"
            value={searchUsers.data.name}
            onInput={(e) => searchUsers.setData('name', e.currentTarget.value)}
          />
        </label>
        <button onClick={performQuery} id="query-button">
          Search Users (QUERY)
        </button>
        <Show when={lastQueryResponse()}>
          {(response) => (
            <div id="query-result">
              {response().method} Success - Name: {response().name}, Query String: {JSON.stringify(response().query)}
            </div>
          )}
        </Show>
      </section>
    </div>
  )
}
