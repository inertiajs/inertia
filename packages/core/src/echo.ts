import { createLiveChannelTracker, liveChannelName, warnRejectedLiveChannel } from './liveChannel'
import { LiveChannel, LiveChannelType, LiveOptions, LiveTransport } from './types'

/**
 * Mirrors Laravel Echo's own `ConnectionStatus` so `EchoInstance` matches
 * structurally, without core depending on `laravel-echo`.
 */
export type EchoConnectionStatus = 'connected' | 'connecting' | 'reconnecting' | 'disconnected' | 'failed'

type EchoChannelType = 'public' | 'private' | 'encrypted' | 'presence'

/**
 * Kept structural so every `@laravel/echo-*` package satisfies it without core
 * depending on any of them.
 */
export interface EchoInstance {
  channel(name: string): EchoChannel
  private(name: string): EchoChannel
  encryptedPrivate(name: string): EchoChannel
  join(name: string): EchoChannel
  leaveChannel(name: string): void
  share?(name: string, type: EchoChannelType): EchoSharedChannel
  socketId(): string | null | undefined
  connector: {
    connectionStatus?(): EchoConnectionStatus
    onConnectionChange(callback: (status: EchoConnectionStatus) => void): VoidFunction
  }
}

interface EchoSharedChannel {
  channel: EchoChannel
  release(): boolean
}

export interface EchoChannel {
  subscription?: { subscribed: boolean }
  subscribed?(callback: VoidFunction): unknown
  listen(event: string, callback: (payload: unknown) => void): unknown
  stopListening(event: string, callback: (payload: unknown) => void): unknown
  error(callback: (status: unknown) => void): unknown
}

export type EchoTransportConfig = {
  echo: () => EchoInstance
  echoIsConfigured: () => boolean
}

const subscribers: Record<LiveChannelType, (echo: EchoInstance, name: string) => EchoChannel> = {
  public: (echo, name) => echo.channel(name),
  private: (echo, name) => echo.private(name),
  presence: (echo, name) => echo.join(name),
  'encrypted-private': (echo, name) => echo.encryptedPrivate(name),
}

// An unrecognised type falls back to a public channel rather than throwing,
// since the manifest is a hand-synced contract with the server
const subscriberFor = (channel: LiveChannel) => subscribers[channel.type as LiveChannelType] ?? subscribers.public

const echoChannelTypes: Record<LiveChannelType, EchoChannelType> = {
  public: 'public',
  private: 'private',
  presence: 'presence',
  'encrypted-private': 'encrypted',
}

/**
 * Laravel already sends the broadcast name. Prefix literal names with `.` so
 * Echo does not apply the app namespace.
 */
const formatEvent = (event: string): string => {
  return ['.', '\\'].includes(event.charAt(0)) ? event : `.${event}`
}

/**
 * Resolves the configured Echo instance for each new listener, so `configureEcho()`
 * swaps are respected, while a listener is always removed from the one it joined.
 */
export const createEchoTransport = ({ echo, echoIsConfigured }: EchoTransportConfig): LiveTransport => {
  const channels = createLiveChannelTracker()
  const watchedChannels = new WeakMap<EchoChannel, Set<string>>()
  const active = new Map<string, { instance: EchoInstance; channel: EchoChannel }>()
  const pending = new Set<EchoChannel>()

  let statusCallback: ((connected: boolean) => void) | null = null
  let watch: { instance: EchoInstance; stop: VoidFunction } | null = null

  // Echo connects the moment it is first resolved, and the socket id is read on
  // every request, so it only comes from an instance a live prop already uses
  let subscribedInstance: EchoInstance | null = null

  const settled = (channel: EchoChannel) => {
    if (pending.delete(channel) && !pending.size) {
      statusCallback?.(true)
    }
  }

  const resolve = (): EchoInstance => {
    if (!echoIsConfigured()) {
      throw new Error(
        'Echo has not been configured. Call `configureEcho()` before Inertia subscribes to a live prop, or pass a `resolve` option to `echo()`.',
      )
    }

    return echo()
  }

  // Watch only after a subscription exists, so resolving Echo does not connect
  // before anything can receive. Re-arm when configureEcho() swaps instances.
  const watchConnection = (instance: EchoInstance): void => {
    if (!statusCallback || watch?.instance === instance) {
      return
    }

    watch?.stop()
    pending.clear()

    // Echo may already be connected when the first live prop joins it.
    let connected = instance.connector.connectionStatus?.() === 'connected'
    let hasConnected = connected

    if (connected) {
      statusCallback(true)
    }

    watch = {
      instance,
      stop: instance.connector.onConnectionChange((status: EchoConnectionStatus) => {
        if (status !== 'connected') {
          connected = false
          pending.clear()
          statusCallback?.(false)
          return
        }

        if (connected) {
          return
        }

        // Pusher and Reverb reconnect the socket before authorizing channels.
        // Wait for those subscriptions so a broadcast cannot slip past the reload.
        if (hasConnected) {
          active.forEach((entry) => {
            if (entry.instance === instance && entry.channel.subscription?.subscribed === false) {
              pending.add(entry.channel)
            }
          })
        }

        connected = true
        hasConnected = true

        if (!pending.size) {
          statusCallback?.(true)
        }
      }),
    }
  }

  return {
    subscribe(channel, event, handler) {
      const name = formatEvent(event)
      const instance = resolve()
      const type = echoChannelTypes[channel.type as LiveChannelType] ?? 'public'

      // Sharing counts this listener alongside everything else on this Echo instance,
      // such as useEcho(), so neither side leaves the channel while the other still listens
      const shared = typeof instance.share === 'function' ? instance.share(channel.name, type) : null
      const echoChannel = shared ? shared.channel : subscriberFor(channel)(instance, channel.name)

      echoChannel.listen(name, handler)

      subscribedInstance = instance
      watchConnection(instance)

      channels.acquire(channel)
      const fullName = liveChannelName(channel)

      if (echoChannel.subscribed && echoChannel.subscription) {
        active.set(fullName, { instance, channel: echoChannel })
      }

      // Echo offers no way to unbind this. Leaving discards the channel object,
      // but a shared one can outlive every live prop, so it binds once per object.
      const watched = watchedChannels.get(echoChannel) ?? new Set<string>()

      if (!watched.has(fullName)) {
        watchedChannels.set(echoChannel, watched.add(fullName))
        if (echoChannel.subscription) {
          echoChannel.subscribed?.(() => settled(echoChannel))
        }
        echoChannel.error((status: unknown) => {
          warnRejectedLiveChannel(fullName, status)
          settled(echoChannel)
        })
      }

      return () => {
        echoChannel.stopListening(name, handler)

        // Unbinding the callback leaves the channel itself subscribed, so the
        // last listener has to leave it as well
        if (channels.release(channel)) {
          active.delete(fullName)
          settled(echoChannel)
          if (!shared) {
            instance.leaveChannel(fullName)
            watched.delete(fullName)
          }
        }

        // Once Echo has left a shared channel, the object may be handed out again unwatched
        if (shared?.release()) {
          watched.delete(fullName)
        }

        if (!channels.hasAny()) {
          subscribedInstance = null
        }
      }
    },

    socketId: () => subscribedInstance?.socketId() ?? null,

    onStatusChange(callback) {
      statusCallback = callback

      if (channels.hasAny()) {
        watchConnection(resolve())
      }

      return () => {
        statusCallback = null
        pending.clear()
        watch?.stop()
        watch = null
      }
    },
  }
}

export type EchoOptions = {
  resolve?: () => EchoInstance
} & Omit<LiveOptions, 'transport'>

/**
 * An adapter supplies the bindings for its own `@laravel/echo-*` package.
 * Resolving the instance yourself replaces them, and counts as configured by
 * definition.
 */
export const echoLive = (
  { echo, echoIsConfigured }: EchoTransportConfig,
  { resolve, ...options }: EchoOptions = {},
): LiveOptions => ({
  transport: createEchoTransport({
    echo: resolve ?? echo,
    echoIsConfigured: resolve ? () => true : echoIsConfigured,
  }),
  ...options,
})
