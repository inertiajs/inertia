import { router } from '@inertiajs/solid'

export default (props: { page: number; timestamp: number }) => {
  const prefetchPage2 = () => {
    router.prefetch('/prefetch/preserve-state', { method: 'get', data: { page: 2 } }, { cacheFor: '30s' })
  }

  const loadPage2WithoutPreserveState = () => {
    router.get('/prefetch/preserve-state', { page: 2 }, { preserveState: false })
  }

  const loadPage2WithPreserveState = () => {
    router.get('/prefetch/preserve-state', { page: 2 }, { preserveState: true })
  }

  return (
    <div>
      <div>Current Page: {props.page}</div>
      <div>Timestamp: {props.timestamp}</div>

      <h3>Prefetch:</h3>
      <button onClick={prefetchPage2}>Prefetch Page 2</button>

      <h3>Load (should use cache if prefetched):</h3>
      <button onClick={loadPage2WithoutPreserveState}>Load Page 2 (preserveState: false)</button>
      <button onClick={loadPage2WithPreserveState}>Load Page 2 (preserveState: true)</button>
    </div>
  )
}
