import { Deferred } from '@inertiajs/solid'

export default (props: { largeData?: string }) => {
  return (
    <div>
      <h1>History Quota Test - Deferred</h1>

      <Deferred data="largeData" fallback={<p>Loading large data...</p>}>
        <p>Data size: {props.largeData?.length?.toLocaleString()} bytes</p>
      </Deferred>
    </div>
  )
}
