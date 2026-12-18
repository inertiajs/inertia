import { createSignal, onSettled } from 'solid-js'
import { counts } from './whenMountedCounts'

const WhenMountedChild = () => {
  const [status, setStatus] = createSignal<'pending' | 'ready'>('pending')
  const [count, setCount] = createSignal(0)
  const mounts = ++counts.childMounts

  onSettled(() => {
    const timer = setTimeout(() => setStatus('ready'), 100)

    return () => clearTimeout(timer)
  })

  return (
    <div>
      <span id="child-status">{status()}</span>
      <span id="child-count">{count()}</span>
      <span id="fallback-renders">{counts.fallbackRenders}</span>
      <span id="child-mounts">{mounts}</span>
      <button id="child-increment" onClick={() => setCount((c) => c + 1)}>
        Increment
      </button>
    </div>
  )
}

export default WhenMountedChild
