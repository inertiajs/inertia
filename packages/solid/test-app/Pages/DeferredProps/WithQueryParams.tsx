import { Deferred, usePage } from '@inertiajs/solid'

const Users = () => {
  const page = usePage<{ users?: { text: string } }>()

  return <div>{page.props.users?.text}</div>
}

export default () => {
  const page = usePage<{ filter: string }>()

  return (
    <>
      <div>Filter: {page.props.filter}</div>

      <Deferred data="users" fallback={<div>Loading users...</div>}>
        <Users />
      </Deferred>
    </>
  )
}
