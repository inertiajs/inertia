export default (props: { status: number }) => {
  return (
    <div>
      <h1>Error Page</h1>
      <p id="status">{props.status}</p>
    </div>
  )
}
