import { Deferred, Link, router } from '@inertiajs/solid'

export default (props: { term: string | null; results?: string; reloadedAt: number | null }) => {
  return (
    <div>
      <p id="term">Term: {props.term ?? 'nothing'}</p>
      <p id="reloaded-at">Reloaded at: {props.reloadedAt ?? 'never'}</p>

      <Deferred data="results" fallback={<p>Loading results...</p>}>
        <p id="results">{props.results}</p>
      </Deferred>

      <Link method="query" href="/query-visits/search" data={{ term: 'apple' }}>
        Search Apple
      </Link>
      <Link method="query" href="/query-visits/search" data={{ term: 'banana' }}>
        Search Banana
      </Link>
      <button onClick={() => router.reload({ only: ['reloadedAt'] })}>Reload</button>
      <button onClick={() => router.reload({ only: ['reloadedAt'], headers: { 'X-Slow': 'true' } })}>
        Slow reload
      </button>
      <button onClick={() => router.reload({ data: { term: 'cherry' } })}>Reload with Cherry</button>
      <button onClick={() => router.push({ url: '/query-visits/search-elsewhere' })}>Push elsewhere</button>
      <Link href="/dump/get">Leave</Link>
    </div>
  )
}
