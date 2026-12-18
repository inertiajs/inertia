import { router } from '@inertiajs/solid'

export default (props: {
  users: { data: { id: number; name: string }[]; meta: { page: number; perPage: number } }
}) => {
  const loadMore = () => {
    router.reload({
      only: ['users'],
      data: { page: props.users.meta.page + 1 },
    })
  }

  return (
    <div>
      <p id="users">{props.users.data.map((user) => user.name).join(', ')}</p>
      <p id="meta">
        Page: {props.users.meta.page}, Per Page: {props.users.meta.perPage}
      </p>
      <button onClick={loadMore}>Load More</button>
    </div>
  )
}
