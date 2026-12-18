import { Link } from '@inertiajs/solid'
import { For } from 'solid-js'

export default (props: {
  project: { id: number; name: string }
  items: { id: number; name: string; completed: boolean }[]
}) => {
  return (
    <div>
      <h1>{props.project.name}</h1>

      <For each={props.items}>
        {(item) => (
          <div class="item">
            <span class="item-name">{item.name}</span>
            <span class="item-status">{item.completed ? 'Completed' : 'Open'}</span>
          </div>
        )}
      </For>

      <Link href="/optimistic/projects/1">Project 1</Link>
      <Link href="/optimistic/projects/2">Project 2</Link>
    </div>
  )
}
