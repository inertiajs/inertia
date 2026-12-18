import { Link } from '@inertiajs/solid'

export default (props: { term: string | null }) => {
  return (
    <div>
      <p id="results">Results for: {props.term ?? 'nothing'}</p>

      <Link method="query" href="/prefetch/query" data={{ term: 'apple' }} prefetch>
        Search Apple
      </Link>
      <Link method="query" href="/prefetch/query" data={{ term: 'banana' }} prefetch>
        Search Banana
      </Link>
    </div>
  )
}
