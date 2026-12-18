import { router, usePage } from '@inertiajs/solid'

export default () => {
  const page = usePage<{
    data: {
      items: { id: number; name: string }[]
      label: string
    }
  }>()

  const loadMore = () => {
    router.reload({
      only: ['data'],
      data: { page: 2 },
    })
  }

  return (
    <>
      <p id="items">{page.props.data.items.map((i) => i.name).join(', ')}</p>
      <p id="label">Label: {page.props.data.label}</p>
      <button onClick={loadMore}>Load More</button>
    </>
  )
}
