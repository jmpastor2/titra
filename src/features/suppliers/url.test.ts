import { describe, expect, it } from 'vitest'
import { hostOf, normaliseUrl } from './url'

describe('normaliseUrl', () => {
  it('adds https to a bare address and keeps a full one', () => {
    expect(normaliseUrl('tienda.com/viales')).toBe('https://tienda.com/viales')
    expect(normaliseUrl(' http://a.es ')).toBe('http://a.es/')
  })

  it('refuses what is not a web address', () => {
    expect(normaliseUrl('javascript:alert(1)')).toBeNull()
    expect(normaliseUrl('hola')).toBeNull()
    expect(normaliseUrl('')).toBeNull()
  })
})

describe('hostOf', () => {
  it('drops www', () => {
    expect(hostOf('https://www.tienda.com/x')).toBe('tienda.com')
  })
})
