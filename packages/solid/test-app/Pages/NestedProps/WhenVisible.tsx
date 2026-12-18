import { WhenVisible, usePage } from '@inertiajs/solid'

const Visitors = () => {
  const page = usePage<{ stats?: { visitors: number } }>()

  return <p id="visitors">Visitors: {page.props.stats?.visitors}</p>
}

export default () => {
  return (
    <div style={{ 'margin-top': '2000px', padding: '20px' }}>
      <WhenVisible data="stats.visitors" fallback={<p id="loading">Loading visitors...</p>}>
        <Visitors />
      </WhenVisible>
    </div>
  )
}
