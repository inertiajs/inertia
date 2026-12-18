import { Head } from '@inertiajs/solid'
import { createSignal } from 'solid-js'

export default () => {
  const [title, setTitle] = createSignal('Initial Title')
  const [description, setDescription] = createSignal('Initial description')

  const updateMeta = () => {
    setTitle('Updated Title')
    setDescription('Updated description')
  }

  return (
    <>
      <Head title={title()}>
        <meta name="description" content={description()} head-key="description" />
        <meta name="author" content="Test Author" />
      </Head>

      <div>
        <h1>Dynamic Head Updates</h1>
        <button id="update-meta" onClick={updateMeta}>
          Update Meta
        </button>
        <p>Current title: {title()}</p>
        <p>Current description: {description()}</p>
      </div>
    </>
  )
}
