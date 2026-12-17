const hiddenInputSelector = 'input[type="hidden"][name]'

/**
 * Observes form changes that don't dispatch input or change events, like UI libraries updating
 * hidden or controlled inputs, or toggling a checkbox with a plain (non-mouse) click event.
 */
export function observeFormChanges(form: HTMLFormElement, callback: () => void): () => void {
  const observer = new MutationObserver((mutations) => {
    if (mutations.some((mutation) => affectsFormData(form, mutation))) {
      callback()
    }
  })

  const onClick = (event: Event) => {
    if (!(event instanceof MouseEvent) && isCheckable(event.target)) {
      callback()
    }
  }

  observer.observe(form, { attributes: true, attributeFilter: ['value'], childList: true, subtree: true })
  form.addEventListener('click', onClick)

  return () => {
    observer.disconnect()
    form.removeEventListener('click', onClick)
  }
}

function affectsFormData(form: HTMLFormElement, mutation: MutationRecord): boolean {
  if (mutation.type === 'attributes') {
    const target = mutation.target

    return target instanceof HTMLInputElement && target.form === form && target.name !== ''
  }

  return [...mutation.addedNodes, ...mutation.removedNodes].some(
    (node) =>
      node instanceof Element &&
      (node.matches(hiddenInputSelector) || node.querySelector(hiddenInputSelector) !== null),
  )
}

function isCheckable(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && (target.type === 'checkbox' || target.type === 'radio')
}
