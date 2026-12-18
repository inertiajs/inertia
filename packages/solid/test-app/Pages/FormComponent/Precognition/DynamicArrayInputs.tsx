import { Form } from '@inertiajs/solid'
import { createStore, For, Show } from 'solid-js'

export default () => {
  const [items, setItems] = createStore<Array<{ name: string }>>([])

  function addItem() {
    setItems((draft) => {
      draft.push({ name: '' })
    })
  }

  function updateItem(index: number, value: string) {
    setItems((draft) => {
      draft[index].name = value
    })
  }

  return (
    <div>
      <button id="add-item" onClick={addItem}>
        Add Item
      </button>

      <Form action="/precognition/dynamic-array-inputs" method="post" validationTimeout={100}>
        {(form) => (
          <>
            <For each={items}>
              {(item, idx) => (
                <div>
                  <input
                    value={item.name}
                    name={`items.${idx()}.name`}
                    onInput={(e) => updateItem(idx(), e.currentTarget.value)}
                    onBlur={() => form.validate(`items.${idx()}.name`)}
                  />
                  <Show when={form.invalid(`items.${idx()}.name`)}>
                    <p id={`items.${idx()}.name-error`}>{form.errors[`items.${idx()}.name`]}</p>
                  </Show>
                </div>
              )}
            </For>

            <Show when={form.validating}>
              <p>Validating...</p>
            </Show>
          </>
        )}
      </Form>
    </div>
  )
}
