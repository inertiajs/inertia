import { WhenVisible } from '@inertiajs/solid'
import { createSignal } from 'solid-js'

const Foo = (props: { label: string }) => {
  return <div>{props.label}</div>
}

export default () => {
  const [count, setCount] = createSignal(0)

  return (
    <>
      <div style={{ 'margin-top': '5000px' }}>
        <WhenVisible data="foo" fallback={<div>Loading first one...</div>}>
          <Foo label="First one is visible!" />
        </WhenVisible>
      </div>

      <div style={{ 'margin-top': '5000px' }}>
        <WhenVisible buffer={1000} data="foo" fallback={() => <div>Loading second one...</div>}>
          {() => <Foo label="Second one is visible!" />}
        </WhenVisible>
      </div>

      <div style={{ 'margin-top': '5000px' }}>
        <WhenVisible data="foo" fallback={<div>Loading third one...</div>} always>
          <Foo label="Third one is visible!" />
        </WhenVisible>
      </div>

      <div style={{ 'margin-top': '5000px' }}>
        {/* @ts-expect-error - WhenVisible requires a child, we should check whether this is a bug or not */}
        <WhenVisible data="foo" fallback={<div>Loading fourth one...</div>}></WhenVisible>
      </div>

      <div style={{ 'margin-top': '6000px' }}>
        <WhenVisible
          fallback={<div>Loading fifth one...</div>}
          always
          params={{
            data: {
              count: count(),
            },
            onSuccess: () => {
              setCount((c) => c + 1)
            },
          }}
        >
          <Foo label={`Count is now ${count()}`} />
        </WhenVisible>
      </div>
    </>
  )
}
