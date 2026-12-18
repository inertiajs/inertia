import { Link } from '@inertiajs/solid'
import { createEffect, createSignal } from 'solid-js'

export default (props: { nestedA: { count: number }; nestedB: { date: number } }) => {
  const [effectACount, setEffectACount] = createSignal(0)
  const [effectBCount, setEffectBCount] = createSignal(0)

  createEffect(
    () => props.nestedA.count,
    () => {
      setEffectACount((count) => count + 1)
    },
  )

  createEffect(
    () => props.nestedB.date,
    () => {
      setEffectBCount((count) => count + 1)
    },
  )

  return (
    <div>
      <h1>Preserve Equal Props</h1>
      <p id="count-a">Count A: {props.nestedA.count}</p>
      <p id="date-b">Date B: {props.nestedB.date}</p>
      <p id="effect-a">Effect A Count: {effectACount()}</p>
      <p id="effect-b">Effect B Count: {effectBCount()}</p>
      <Link method="post" href="/preserve-equal-props/back" preserveState>
        Submit and redirect back
      </Link>
    </div>
  )
}
