import { usePage } from '@inertiajs/solid'
import { For } from 'solid-js'

interface DeferredFoodItem {
  id: number
  name: string
}

export default function DeferredFood() {
  const page = usePage<{ foods?: DeferredFoodItem[] }>()

  return (
    <For each={page.props.foods ?? []}>
      {(food) => (
        <div>
          <p>
            #{food.id}: {food.name}
          </p>
        </div>
      )}
    </For>
  )
}
