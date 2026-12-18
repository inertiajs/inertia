export default (props: { redirected: boolean }) => {
  return (
    <div>
      <div id="redirect-target">This is RedirectTarget</div>
      <div id="redirected">Redirected: {String(props.redirected)}</div>
    </div>
  )
}
