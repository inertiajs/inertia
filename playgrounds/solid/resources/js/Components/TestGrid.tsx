import type { JSX } from '@solidjs/web'

const TestGrid = (props: { children?: JSX.Element }) => {
  return <div class="mt-6 grid grid-cols-3 gap-4">{props.children}</div>
}

export default TestGrid
