import { describe, expect, it } from 'vitest'
import { parse, stringify } from '../src/queryString'

describe('stringify', () => {
  it('encodes keys containing query string delimiters', () => {
    expect(stringify({ 'a&b': 'c', 'x=y': '1' }, 'brackets')).toBe('?a%26b=c&x%3Dy=1')
  })

  it('encodes nested keys but keeps the structural brackets literal', () => {
    expect(stringify({ filters: { 'a b': '2', 'k[0]': '3' } }, 'brackets')).toBe(
      '?filters[a%20b]=2&filters[k%5B0%5D]=3',
    )
  })

  it('round-trips keys with delimiters through parse', () => {
    const data = { 'a&b': 'c', filters: { 'a b': '2' } }

    expect(parse(stringify(data, 'brackets'))).toEqual(data)
  })
})
