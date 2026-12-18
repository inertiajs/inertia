import { Head } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

export default () => {
  const [showDescription, setShowDescription] = createSignal(true)
  const [showKeywords, setShowKeywords] = createSignal(false)

  const toggleDescription = () => {
    setShowDescription(!showDescription())
  }

  const toggleKeywords = () => {
    setShowKeywords(!showKeywords())
  }

  return (
    <>
      <Head title="Conditional Rendering">
        <Show when={showDescription()}>
          <meta name="description" content="This description is conditionally rendered" head-key="description" />
        </Show>
        <Show when={showKeywords()}>
          <meta name="keywords" content="vue, test, conditional" head-key="keywords" />
        </Show>
        <meta name="always-present" content="This is always here" />
      </Head>

      <div>
        <h1>Conditional Head Rendering</h1>
        <button id="toggle-description" onClick={toggleDescription}>
          {showDescription() ? 'Hide' : 'Show'} Description
        </button>
        <button id="toggle-keywords" onClick={toggleKeywords}>
          {showKeywords() ? 'Hide' : 'Show'} Keywords
        </button>
        <p>Description visible: {showDescription().toString()}</p>
        <p>Keywords visible: {showKeywords().toString()}</p>
      </div>
    </>
  )
}
