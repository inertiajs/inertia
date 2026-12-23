declare module 'svelte/elements' {
  export interface HTMLAttributes<T extends EventTarget> {
    'oncancel-token'?: ((event: CustomEvent<{ token: any }>) => void) | (() => void)
  }
}

export {}
