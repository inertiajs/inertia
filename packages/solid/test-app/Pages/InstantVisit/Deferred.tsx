import { Deferred } from '@inertiajs/solid'

export default (props: { title?: string; heavyData?: string }) => {
  return (
    <div>
      <div id="deferred">This is Deferred</div>
      <div id="title">Title: {props.title ?? 'none'}</div>

      <Deferred data="heavyData" fallback={<div id="heavy-loading">Loading heavy data...</div>}>
        <div id="heavy-data">Heavy: {props.heavyData}</div>
      </Deferred>
    </div>
  )
}
