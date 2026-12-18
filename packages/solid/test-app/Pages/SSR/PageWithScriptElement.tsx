export default (props: { message: string }) => (
  <div>
    <h1 data-testid="ssr-title">SSR Page With Script Element</h1>
    <p data-testid="message">{props.message}</p>
  </div>
)
