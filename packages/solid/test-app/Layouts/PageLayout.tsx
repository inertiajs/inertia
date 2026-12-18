import type { JSX } from '@solidjs/web'

export default (props: { children?: JSX.Element }) => {
  return (
    <div id="page-layout">
      <span>Page Layout</span>
      {props.children}
    </div>
  )
}
