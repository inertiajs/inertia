import { describe, expect, it } from 'vitest'
import { toRequestData } from '../src/requestData'

describe('toRequestData', () => {
  it('returns a copy that does not change along with the original', () => {
    const data = { user: { name: 'John' }, tags: ['a'] }
    const requestData = toRequestData(data)

    data.user.name = 'Jane'
    data.tags.push('b')

    expect(requestData).toEqual({ user: { name: 'John' }, tags: ['a'] })
  })

  it('converts big integers to their digits', () => {
    expect(toRequestData({ id: 900719925474099988n, deep: [1n, { nested: -2n }] })).toEqual({
      id: '900719925474099988',
      deep: ['1', { nested: '-2' }],
    })
  })

  it('supports class instances that serialize private fields', () => {
    class Money {
      #amount = 5

      toJSON() {
        return this.#amount
      }
    }

    expect(toRequestData({ price: new Money() })).toEqual({ price: 5 })
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'raw'],
    ['FormData', new FormData()],
    ['URLSearchParams', new URLSearchParams({ foo: 'bar' })],
    ['a Blob', new Blob(['raw'])],
    ['an ArrayBuffer', new ArrayBuffer(1)],
    ['an array buffer view', new Uint8Array(1)],
    ['a ReadableStream', new ReadableStream()],
    ['a FormData from another realm', { [Symbol.toStringTag]: 'FormData' }],
  ])('leaves %s untouched', (_type, data) => {
    expect(toRequestData(data)).toBe(data)
  })
})
