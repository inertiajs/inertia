import type { LiveOptions } from '@inertiajs/core'
import { echoLive, type EchoInstance, type EchoOptions } from '@inertiajs/core/echo'

export type { EchoInstance, EchoOptions }

let configuredEcho: (() => EchoInstance) | null = null

/**
 * Registers the Laravel Echo instance (or lazy resolver) used by `echo()` when no
 * per-call `resolve` option is passed.
 */
export function configureEcho(instance: EchoInstance | (() => EchoInstance)): void {
  configuredEcho = typeof instance === 'function' ? instance : () => instance
}

/**
 * Returns whether an Echo instance has been configured via `configureEcho()` or
 * exposed globally on `window.Echo`.
 */
export function echoIsConfigured(): boolean {
  if (configuredEcho !== null) {
    return true
  }

  return typeof window !== 'undefined' && Boolean((window as unknown as { Echo?: EchoInstance }).Echo)
}

function resolveEcho(): EchoInstance {
  if (configuredEcho !== null) {
    return configuredEcho()
  }

  const globalEcho = typeof window !== 'undefined' ? (window as unknown as { Echo?: EchoInstance }).Echo : undefined

  if (!globalEcho) {
    throw new Error(
      'Echo has not been configured. Call `configureEcho()` before Inertia subscribes to a live prop, or pass a `resolve` option to `echo()`.',
    )
  }

  return globalEcho
}

/** Delivers live prop updates over the configured Laravel Echo instance. */
export const echo = (options: EchoOptions = {}): LiveOptions =>
  echoLive({ echo: resolveEcho, echoIsConfigured }, options)
