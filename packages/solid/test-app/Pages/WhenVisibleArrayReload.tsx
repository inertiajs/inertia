import { router, WhenVisible } from '@inertiajs/solid'

interface Props {
  firstData?: {
    text: string
  }
  secondData?: {
    text: string
  }
}

export default (props: Props) => {
  const handleReload = () => {
    router.reload()
  }

  return (
    <div>
      <h1>WhenVisible + Array Props + Reload</h1>

      <button onClick={handleReload}>Reload Page</button>

      <div style={{ 'margin-top': '2000px', padding: '20px', border: '1px solid #ccc' }}>
        <WhenVisible data={['firstData', 'secondData']} fallback={<p>Loading array data...</p>}>
          <div>
            <p>{props.firstData?.text}</p>
            <p>{props.secondData?.text}</p>
          </div>
        </WhenVisible>
      </div>
    </div>
  )
}
