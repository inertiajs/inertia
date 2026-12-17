const hiddenInputSelector = 'input[type="hidden"][name]'

/**
 * Hidden inputs don't dispatch input or change events when their value changes or when
 * they're added or removed, so observe the form to detect these changes to its data.
 */
export function observeFormMutations(form: HTMLFormElement, callback: () => void): () => void {
  const observer = new MutationObserver((mutations) => {
    if (mutations.some((mutation) => affectsHiddenInputs(form, mutation))) {
      callback()
    }
  })

  observer.observe(form, { attributes: true, attributeFilter: ['value'], childList: true, subtree: true })

  return () => observer.disconnect()
}

function affectsHiddenInputs(form: HTMLFormElement, mutation: MutationRecord): boolean {
  if (mutation.type === 'attributes') {
    const target = mutation.target

    return target instanceof HTMLInputElement && target.form === form && target.matches(hiddenInputSelector)
  }

  return [...mutation.addedNodes, ...mutation.removedNodes].some(
    (node) =>
      node instanceof Element &&
      (node.matches(hiddenInputSelector) || node.querySelector(hiddenInputSelector) !== null),
  )
}
