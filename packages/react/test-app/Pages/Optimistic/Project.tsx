import { Link, router } from '@inertiajs/react'

interface Item {
  id: number
  name: string
  completed: boolean
}

export default ({ project, items }: { project: { id: number; name: string }; items: Item[] }) => {
  const toggle = (item: Item, error = false) => {
    router
      .optimistic<{ items: Item[] }>((props) => ({
        items: props.items.map((i) => (i.id === item.id ? { ...i, completed: !i.completed } : i)),
      }))
      .patch(`/optimistic/projects/items/${item.id}?error=${error ? '1' : '0'}`)
  }

  return (
    <div>
      <h1>{project.name}</h1>

      {items.map((item) => (
        <div key={item.id} className="item">
          <span className="item-name">{item.name}</span>
          <span className="item-status">{item.completed ? 'Completed' : 'Open'}</span>
          <button className="toggle-btn" onClick={() => toggle(item)}>
            Toggle
          </button>
          <button className="toggle-error-btn" onClick={() => toggle(item, true)}>
            Toggle (Error)
          </button>
        </div>
      ))}

      <Link href="/optimistic/projects/1">Project 1</Link>
      <Link href="/optimistic/projects/2">Project 2</Link>
    </div>
  )
}
