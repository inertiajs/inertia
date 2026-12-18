import type { JSX } from '@solidjs/web'

export default (props: { children?: JSX.Element }) => {
  return (
    <div id="default-layout">
      <span>Default Layout</span>
      {props.children}
    </div>
  )
}
