import { router, usePage } from '@inertiajs/solid'

export default () => {
  const page = usePage<{
    feed: {
      posts: { id: number; title: string }[]
      meta: { page: number }
    }
  }>()

  const loadMore = () => {
    router.reload({
      only: ['feed'],
      data: { page: page.props.feed.meta.page + 1 },
    })
  }

  return (
    <>
      <p id="posts">{page.props.feed.posts.map((p) => p.title).join(', ')}</p>
      <p id="meta">Page: {page.props.feed.meta.page}</p>
      <button onClick={loadMore}>Load More</button>
    </>
  )
}
