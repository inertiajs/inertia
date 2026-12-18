import { Head, router, useForm } from '@inertiajs/solid'
import { createSignal, For, Show } from 'solid-js'

interface Todo {
  id: number
  name: string
  done: boolean
}

const Optimistic = (props: { todos: Todo[] }) => {
  const [newTodoName, setNewTodoName] = createSignal('')

  const addForm = useForm({ name: '' })

  const addTodo = (e: SubmitEvent) => {
    e.preventDefault()

    const name = newTodoName().trim()
    setNewTodoName('')

    addForm.transform(() => ({ name }))

    addForm
      .optimistic<{ todos: Todo[] }>((pageProps) => ({
        todos: [...pageProps.todos, { id: Date.now(), name: name || '(empty)', done: false }],
      }))
      .post('/optimistic', {
        preserveScroll: true,
        onSuccess: () => {
          setNewTodoName('')
        },
        onError: () => {
          setNewTodoName(name)
        },
      })
  }

  const toggleTodo = (todo: Todo) => {
    router
      .optimistic<{ todos: Todo[] }>((pageProps) => ({
        todos: pageProps.todos.map((t) => (t.id === todo.id ? { ...t, done: !t.done } : t)),
      }))
      .patch(`/optimistic/${todo.id}`, {}, { preserveScroll: true })
  }

  const deleteTodo = (todo: Todo) => {
    router
      .optimistic<{ todos: Todo[] }>((pageProps) => ({
        todos: pageProps.todos.filter((t) => t.id !== todo.id),
      }))
      .delete(`/optimistic/${todo.id}`, { preserveScroll: true })
  }

  const resetTodos = () => {
    router.optimistic<{ todos: Todo[] }>(() => ({ todos: [] })).post('/optimistic/reset')
  }

  return (
    <>
      <Head title="Optimistic" />
      <h1 class="text-3xl">Optimistic</h1>
      <div class="mt-6 max-w-md space-y-4">
        <form onSubmit={addTodo} class="flex gap-2">
          <div class="flex-1">
            <input
              type="text"
              value={newTodoName()}
              onInput={(e) => setNewTodoName(e.currentTarget.value)}
              placeholder="What needs to be done?"
              class="w-full appearance-none rounded-sm border border-gray-200 px-2 py-1 shadow-xs"
            />
            <Show when={addForm.errors.name}>
              <div class="mt-2 text-sm text-red-600">{addForm.errors.name}</div>
            </Show>
          </div>
          <button type="submit" class="rounded-sm bg-slate-800 px-4 py-1 text-white">
            Add
          </button>
        </form>

        <ul class="space-y-2">
          <For each={props.todos} keyed={(todo) => todo.id}>
            {(todo) => (
              <li class="flex items-center gap-2 rounded-sm border border-gray-200 px-3 py-2">
                <input type="checkbox" checked={todo().done} onChange={() => toggleTodo(todo())} />
                <span class={`flex-1 ${todo().done ? 'text-gray-400 line-through' : ''}`}>{todo().name}</span>
                <button onClick={() => deleteTodo(todo())} class="text-sm text-red-600">
                  Delete
                </button>
              </li>
            )}
          </For>
        </ul>

        <div>
          <button type="button" onClick={resetTodos} class="text-sm text-gray-500 underline">
            Reset
          </button>
        </div>
      </div>
    </>
  )
}

export default Optimistic
