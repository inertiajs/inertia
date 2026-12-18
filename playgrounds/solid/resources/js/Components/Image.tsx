import { createSignal, Show } from 'solid-js'

export default function Image(props: { id: number; url: string }) {
  const [loaded, setLoaded] = createSignal(false)

  return (
    <div class="relative aspect-square overflow-hidden rounded-lg bg-gray-200">
      <Show when={!loaded()}>
        <div class="absolute inset-0 animate-pulse bg-gray-300" aria-hidden="true" />
      </Show>

      <img
        src={props.url}
        loading="lazy"
        decoding="async"
        class={`h-full w-full object-cover transition duration-500 ease-out ${
          loaded() ? 'blur-0 scale-100 opacity-100' : 'scale-105 opacity-0 blur-sm'
        }`}
        onLoad={() => setLoaded(true)}
      />

      <span class="pointer-events-none absolute bottom-2 left-2 rounded bg-black/50 px-2 py-1 text-sm text-white">
        {props.id}
      </span>
    </div>
  )
}
