<script lang="ts">
  import { Form } from '@inertiajs/svelte'

  let switchInput: HTMLInputElement = $state(null!)

  // Mimics how Radix and Zag update a hidden checkbox and dispatch a plain click event
  const toggleSwitch = () => {
    const setChecked = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')!.set!

    setChecked.call(switchInput, !switchInput.checked)
    switchInput.dispatchEvent(new Event('click', { bubbles: true }))
  }
</script>

<Form action="/dump/post" method="post">
  {#snippet children({ isDirty })}
    <h1>Synthetic Click</h1>

    <div>
      Form is <span>{isDirty ? 'dirty' : 'clean'}</span>
    </div>

    <button type="button" onclick={toggleSwitch}>Toggle switch</button>
    <input bind:this={switchInput} type="checkbox" name="switch" id="switch" aria-hidden="true" hidden />

    <label>
      <input type="checkbox" name="newsletter" id="newsletter" />
      Newsletter
    </label>
  {/snippet}
</Form>
