import { Link } from '@inertiajs/react'

export default ({
  project,
  items,
}: {
  project: { id: number; name: string }
  items: { id: number; name: string; completed: boolean }[]
}) => {
  return (
    <div>
      <h1>{project.name}</h1>

      {items.map((item) => (
        <div key={item.id} className="item">
          <span className="item-name">{item.name}</span>
          <span className="item-status">{item.completed ? 'Completed' : 'Open'}</span>
        </div>
      ))}

      <Link href="/optimistic/projects/1">Project 1</Link>
      <Link href="/optimistic/projects/2">Project 2</Link>
    </div>
  )
}
