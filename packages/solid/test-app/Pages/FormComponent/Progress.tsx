import { Form } from '@inertiajs/solid'
import { createSignal, onSettled } from 'solid-js'

export default () => {
  const [showProgress, setShowProgress] = createSignal<boolean | undefined>(undefined)
  const [nprogressAppearances, setNprogressAppearances] = createSignal(0)

  function disableProgress() {
    setShowProgress(false)
  }

  onSettled(() => {
    let nprogressVisible = false

    const observer = new MutationObserver(() => {
      const nprogressElement = document.querySelector('#nprogress') as HTMLElement | null
      const nprogressIsCurrentlyVisible =
        nprogressElement &&
        ('popover' in HTMLElement.prototype
          ? nprogressElement.matches(':popover-open')
          : nprogressElement.style.display !== 'none')

      if (nprogressIsCurrentlyVisible) {
        if (!nprogressVisible) {
          nprogressVisible = true
          setNprogressAppearances((previousCount) => previousCount + 1)
        }
      } else {
        nprogressVisible = false
      }
    })

    observer.observe(document.body, { childList: true, subtree: true })

    return () => observer.disconnect()
  })

  return (
    <Form action="/form-component/progress" method="post" showProgress={showProgress()}>
      <h1>Progress</h1>

      <div>
        Nprogress appearances: <span id="nprogress-appearances">{nprogressAppearances()}</span>
      </div>

      <div>
        <button type="button" onClick={disableProgress}>
          Disable Progress
        </button>
        <button type="submit">Submit</button>
      </div>
    </Form>
  )
}
