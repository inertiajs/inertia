import { WhenVisible } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default () => {
  return (
    <div style={{ 'margin-top': '5000px' }}>
      <WhenVisible data="lazyData" always fallback={<div>Loading lazy data...</div>}>
        {(slot) => (
          <>
            <div>Lazy data loaded!</div>
            <Show when={slot.fetching}>
              <div>Fetching in background...</div>
            </Show>
          </>
        )}
      </WhenVisible>
    </div>
  )
}
