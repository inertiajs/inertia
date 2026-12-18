import { Form } from '@inertiajs/solid'
import { For } from 'solid-js'

interface Todo {
  id: number
  name: string
  done: boolean
}

export default (props: { todos: Todo[] }) => {
  return (
    <div>
      <h1>Form Component Optimistic</h1>

      <Form
        method="post"
        action="/form-component/optimistic"
        optimistic={(pageProps, data) => ({
          todos: [
            ...((pageProps.todos as Todo[]) || []),
            { id: Date.now(), name: (data.name as string) || '(empty todo...)', done: false },
          ],
        })}
        options={{ preserveScroll: true }}
      >
        {(form) => (
          <>
            <input id="name-input" type="text" name="name" />
            <button id="submit-btn" type="submit" disabled={form.processing}>
              Add Todo
            </button>
          </>
        )}
      </Form>

      <ul id="todo-list">
        <For each={props.todos}>
          {(todo) => (
            <li class="todo-item">
              <span>{todo.name}</span>
            </li>
          )}
        </For>
      </ul>

      <div id="todo-count">Count: {props.todos.length}</div>
    </div>
  )
}
