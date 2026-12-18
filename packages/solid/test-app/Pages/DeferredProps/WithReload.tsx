import { Deferred, router, usePage } from '@inertiajs/solid'

const Results = () => {
  const page = usePage<{ results?: { data: string[]; page: number } }>()

  return (
    <>
      <div id="results-data">{page.props.results?.data?.join(', ')}</div>
      <div id="results-page">Page: {page.props.results?.page}</div>
    </>
  )
}

export default () => {
  const handleReload = () => {
    router.reload({
      data: { page: 2 },
    })
  }

  return (
    <>
      <Deferred data="results" fallback={<div>Loading results...</div>}>
        <Results />
      </Deferred>

      <button onClick={handleReload}>Reload with page 2</button>
    </>
  )
}
