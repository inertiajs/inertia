import { describe, expect, it, vi } from 'vitest'
import { createEchoTransport, type EchoChannel, type EchoConnectionStatus, type EchoInstance } from '../src/echo'
import { orders } from './liveHarness'

const fakeEcho = (label: string, log: string[]) => {
  const channels = new Map<string, EchoChannel>()

  const resolve = (name: string): EchoChannel => {
    if (!channels.has(name)) {
      log.push(`${label} join ${name}`)

      channels.set(name, {
        listen: (event) => log.push(`${label} listen ${name} ${event}`),
        stopListening: (event) => log.push(`${label} stopListening ${name} ${event}`),
        error: () => {},
      })
    }

    return channels.get(name)!
  }

  const instance: EchoInstance = {
    channel: (name) => resolve(name),
    private: (name) => resolve(`private-${name}`),
    encryptedPrivate: (name) => resolve(`private-encrypted-${name}`),
    join: (name) => resolve(`presence-${name}`),
    leaveChannel(name) {
      channels.delete(name)
      log.push(`${label} leave ${name}`)
    },
    socketId: () => `${label}-socket`,
    connector: { onConnectionChange: () => () => {} },
  }

  return instance
}

const prefixes: Record<string, string> = {
  public: '',
  private: 'private-',
  encrypted: 'private-encrypted-',
  presence: 'presence-',
}

const sharingEcho = (log: string[]): EchoInstance => {
  const instance = fakeEcho('echo', log)
  const counts = new Map<string, number>()

  return {
    ...instance,
    share(name, type) {
      const fullName = prefixes[type] + name
      let released = false

      counts.set(fullName, (counts.get(fullName) ?? 0) + 1)
      log.push(`echo share ${fullName}`)

      return {
        channel: instance.channel(fullName),
        release() {
          if (released) {
            return false
          }

          released = true
          log.push(`echo release ${fullName}`)

          const remaining = (counts.get(fullName) ?? 0) - 1

          if (remaining > 0) {
            counts.set(fullName, remaining)

            return false
          }

          counts.delete(fullName)
          instance.leaveChannel(fullName)

          return true
        },
      }
    },
  }
}

const reconnectingEcho = () => {
  const instance = sharingEcho([])
  let notify: (status: EchoConnectionStatus) => void
  instance.connector.onConnectionChange = (callback) => {
    notify = callback
    return () => {}
  }

  const channel = (name: string) => {
    const subscribed = vi.fn<(callback: VoidFunction) => void>()
    const error = vi.fn<(callback: (reason: unknown) => void) => void>()
    const subscription = { subscribed: false }
    Object.assign(instance.private(name), { subscribed, error, subscription })

    return {
      succeed: () => {
        subscription.subscribed = true
        subscribed.mock.calls.forEach(([callback]) => callback())
      },
      reject: () => error.mock.calls.forEach(([callback]) => callback(403)),
    }
  }

  const transport = createEchoTransport({ echo: () => instance, echoIsConfigured: () => true })
  const status = vi.fn()
  transport.onStatusChange!(status)

  return { channel, transport, status, connection: (state: EchoConnectionStatus) => notify(state) }
}

describe('echo transport', () => {
  it('waits for the private channel to resubscribe before reporting a reconnect', () => {
    const { channel, transport, status, connection } = reconnectingEcho()
    const order = channel(orders.name)
    transport.subscribe(orders, 'OrderUpdated', () => {})
    transport.subscribe(orders, 'OrderShipped', () => {})

    connection('connected')
    connection('reconnecting')
    connection('connected')
    connection('connected')

    expect(status.mock.calls).toEqual([[true], [false]])

    order.succeed()

    expect(status.mock.calls).toEqual([[true], [false], [true]])
  })

  it('ignores a late confirmation after another disconnect', () => {
    const { channel, transport, status, connection } = reconnectingEcho()
    const order = channel(orders.name)
    transport.subscribe(orders, 'OrderUpdated', () => {})

    connection('connected')
    connection('disconnected')
    connection('connected')
    connection('disconnected')
    order.succeed()

    expect(status.mock.calls).toEqual([[true], [false], [false]])
  })

  it('does not let a rejected channel block the others after a reconnect', () => {
    const { channel, transport, status, connection } = reconnectingEcho()
    const order = channel(orders.name)
    const invoices = channel('invoices')
    transport.subscribe(orders, 'OrderUpdated', () => {})
    transport.subscribe({ type: 'private', name: 'invoices' }, 'InvoicePaid', () => {})

    connection('connected')
    connection('disconnected')
    connection('connected')
    order.succeed()
    expect(status).toHaveBeenLastCalledWith(false)

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      invoices.reject()
      expect(warn).toHaveBeenCalledOnce()
      expect(status).toHaveBeenLastCalledWith(true)
    } finally {
      warn.mockRestore()
    }
  })

  it('stops waiting only when the last listener leaves a pending channel', () => {
    const { channel, transport, status, connection } = reconnectingEcho()
    const order = channel(orders.name)
    const stopUpdated = transport.subscribe(orders, 'OrderUpdated', () => {})
    const stopShipped = transport.subscribe(orders, 'OrderShipped', () => {})

    connection('connected')
    connection('disconnected')
    connection('connected')
    stopUpdated()
    expect(status).toHaveBeenLastCalledWith(false)
    stopShipped()
    expect(status).toHaveBeenLastCalledWith(true)
    order.succeed()
    expect(status).toHaveBeenCalledTimes(3)
  })

  it('removes a listener from the instance it joined, even after Echo is reconfigured', () => {
    const log: string[] = []
    const first = fakeEcho('first', log)
    const second = fakeEcho('second', log)
    let current = first

    const transport = createEchoTransport({ echo: () => current, echoIsConfigured: () => true })
    const stop = transport.subscribe(orders, 'OrderUpdated', () => {})

    current = second
    log.length = 0

    stop()

    expect(log).toEqual(['first stopListening private-orders.1 .OrderUpdated', 'first leave private-orders.1'])
  })

  it('reads the socket id only from an instance a live prop already uses', () => {
    const log: string[] = []
    const instance = fakeEcho('echo', log)
    const resolveEcho = vi.fn(() => instance)

    const transport = createEchoTransport({ echo: resolveEcho, echoIsConfigured: () => true })

    // Resolving Echo connects it, which a request on a page without live props must not do
    expect(transport.socketId!()).toBeNull()
    expect(resolveEcho).not.toHaveBeenCalled()

    const stop = transport.subscribe(orders, 'OrderUpdated', () => {})

    expect(transport.socketId!()).toBe('echo-socket')

    stop()

    expect(transport.socketId!()).toBeNull()
  })

  it('asks for configureEcho() when a live prop subscribes before Echo is configured', () => {
    const resolveEcho = vi.fn(() => fakeEcho('echo', []))
    const transport = createEchoTransport({ echo: resolveEcho, echoIsConfigured: () => false })

    expect(transport.socketId!()).toBeNull()
    expect(() => transport.subscribe(orders, 'OrderUpdated', () => {})).toThrow('Echo has not been configured')
    expect(resolveEcho).not.toHaveBeenCalled()
  })

  it('shares a channel through share() so it never leaves one that is still in use elsewhere', () => {
    const log: string[] = []
    const instance = sharingEcho(log)
    const transport = createEchoTransport({ echo: () => instance, echoIsConfigured: () => true })

    const elsewhere = instance.share!('orders.1', 'private')

    const stopUpdated = transport.subscribe(orders, 'OrderUpdated', () => {})
    const stopShipped = transport.subscribe(orders, 'OrderShipped', () => {})

    stopUpdated()
    stopShipped()

    expect(log).not.toContain('echo leave private-orders.1')

    elsewhere.release()

    expect(log).toEqual([
      'echo share private-orders.1',
      'echo join private-orders.1',
      'echo share private-orders.1',
      'echo listen private-orders.1 .OrderUpdated',
      'echo share private-orders.1',
      'echo listen private-orders.1 .OrderShipped',
      'echo stopListening private-orders.1 .OrderUpdated',
      'echo release private-orders.1',
      'echo stopListening private-orders.1 .OrderShipped',
      'echo release private-orders.1',
      'echo release private-orders.1',
      'echo leave private-orders.1',
    ])
  })

  it('shares an encrypted channel by the type Echo knows it as', () => {
    const log: string[] = []
    const instance = sharingEcho(log)
    const transport = createEchoTransport({ echo: () => instance, echoIsConfigured: () => true })

    const stop = transport.subscribe({ name: 'vault.1', type: 'encrypted-private' }, 'SecretUpdated', () => {})

    stop()

    expect(log).toContain('echo share private-encrypted-vault.1')
    expect(log).toContain('echo leave private-encrypted-vault.1')
  })

  it('watches a rejoined channel for errors again when Echo reuses the channel object', () => {
    const error = vi.fn()
    const reusedChannel: EchoChannel = { listen: () => {}, stopListening: () => {}, error }
    const instance: EchoInstance = { ...fakeEcho('echo', []), private: () => reusedChannel }
    const transport = createEchoTransport({ echo: () => instance, echoIsConfigured: () => true })

    transport.subscribe(orders, 'OrderUpdated', () => {})()
    transport.subscribe(orders, 'OrderUpdated', () => {})()

    expect(error).toHaveBeenCalledTimes(2)
  })

  it('watches a channel for errors again once Echo has left it and hands the object out again', () => {
    const error = vi.fn()
    const reusedChannel: EchoChannel = { listen: () => {}, stopListening: () => {}, error }

    const instance: EchoInstance = {
      ...fakeEcho('echo', []),
      share: () => ({ channel: reusedChannel, release: () => true }),
    }

    const transport = createEchoTransport({ echo: () => instance, echoIsConfigured: () => true })

    transport.subscribe(orders, 'OrderUpdated', () => {})()
    transport.subscribe(orders, 'OrderUpdated', () => {})()

    expect(error).toHaveBeenCalledTimes(2)
  })

  it('watches each channel for errors when Echo hands out one object for several channels', () => {
    const error = vi.fn()
    const sharedChannel: EchoChannel = { listen: () => {}, stopListening: () => {}, error }

    const instance: EchoInstance = {
      ...fakeEcho('echo', []),
      share: () => ({ channel: sharedChannel, release: () => false }),
    }

    const transport = createEchoTransport({ echo: () => instance, echoIsConfigured: () => true })

    transport.subscribe(orders, 'OrderUpdated', () => {})
    transport.subscribe({ name: 'invoices.1', type: 'private' }, 'InvoicePaid', () => {})

    expect(error).toHaveBeenCalledTimes(2)
  })

  it('watches a shared channel for errors only once, however often live props rejoin it', () => {
    const error = vi.fn()
    const sharedChannel: EchoChannel = { listen: () => {}, stopListening: () => {}, error }

    const instance: EchoInstance = {
      ...fakeEcho('echo', []),
      share: () => ({ channel: sharedChannel, release: () => false }),
    }

    const transport = createEchoTransport({ echo: () => instance, echoIsConfigured: () => true })

    transport.subscribe(orders, 'OrderUpdated', () => {})()
    transport.subscribe(orders, 'OrderUpdated', () => {})()

    expect(error).toHaveBeenCalledTimes(1)
  })
})
