import { Link } from '@inertiajs/solid'
import { For } from 'solid-js'

const pages = Array.from({ length: 20 }, (_, i) => i + 1)

export default (props: { pageNumber: number; largeData: string }) => {
  return (
    <div>
      <h1>History Quota Test - Page {props.pageNumber}</h1>
      <p>Data size: {props.largeData?.length?.toLocaleString()} bytes</p>

      <div style={{ 'margin-top': '20px' }}>
        <For each={pages}>
          {(n) => (
            <Link href={`/history-quota/${n}`} style={{ 'margin-right': '10px' }}>
              Page {n}
            </Link>
          )}
        </For>
        <Link href="/history-quota/deferred">Deferred</Link>
      </div>

      <div style={{ height: '5000px' }}></div>
    </div>
  )
}
