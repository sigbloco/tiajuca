import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CHUNK, decodeValue, encodeValue, readChunks, sharedCookieStorage, splitChunks } from './authStorage'

describe('codificação do login em cookie', () => {
  it('ida e volta com acentos e JSON', () => {
    const v = JSON.stringify({ access_token: 'a.b.c', user: { name: 'Integrante Teste', city: 'São Gonçalo' } })
    const enc = encodeValue(v)
    expect(enc).toMatch(/^[A-Za-z0-9_-]*$/)
    expect(decodeValue(enc)).toBe(v)
  })

  it('divide e junta pedaços na ordem', () => {
    const v = 'x'.repeat(CHUNK * 2 + 10)
    const parts = splitChunks(encodeValue(v))
    expect(parts).toHaveLength(Math.ceil(encodeValue(v).length / CHUNK))
    const cookie = ['outro=1', ...parts.map((p, i) => `k.${i}=${p}`)].reverse().join('; ')
    expect(readChunks(cookie, 'k')).toBe(v)
  })

  it('sem o primeiro pedaço não há valor', () => {
    expect(readChunks('k.1=abc; outro=1', 'k')).toBeNull()
  })
})

/** document.cookie e localStorage de mentira, com domínio, max-age=0 apagando e limite de 4 KB por cookie. */
function fakeBrowser() {
  const jar = new Map<string, string>()
  const ls = new Map<string, string>()
  const g = globalThis as Record<string, unknown>
  g.document = {
    get cookie() { return [...jar].map(([k, v]) => `${k}=${v}`).join('; ') },
    set cookie(line: string) {
      const [pair, ...attrs] = line.split('; ')
      const i = pair.indexOf('=')
      const name = pair.slice(0, i), value = pair.slice(i + 1)
      if (!attrs.includes('domain=.exemplo.com.br')) throw new Error('cookie sem o domínio comum')
      if (attrs.includes('max-age=0')) jar.delete(name)
      else if (line.length <= 4096) jar.set(name, value)
    },
  }
  g.localStorage = { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v), removeItem: (k: string) => void ls.delete(k) }
  return { jar, ls }
}

describe('sharedCookieStorage', () => {
  let b: ReturnType<typeof fakeBrowser>
  beforeEach(() => { b = fakeBrowser() })
  afterEach(() => { delete (globalThis as Record<string, unknown>).document; delete (globalThis as Record<string, unknown>).localStorage })

  it('guarda sessão grande em pedaços e apaga os que sobram', () => {
    const s = sharedCookieStorage('exemplo.com.br')
    const big = JSON.stringify({ t: 'y'.repeat(7000) })
    s.setItem('sb-auth', big)
    expect([...b.jar.keys()].filter((k) => k.startsWith('sb-auth.')).length).toBeGreaterThan(2)
    expect(s.getItem('sb-auth')).toBe(big)
    s.setItem('sb-auth', '{"t":"curto"}')
    expect([...b.jar.keys()]).toEqual(['sb-auth.0'])
    expect(s.getItem('sb-auth')).toBe('{"t":"curto"}')
    s.removeItem('sb-auth')
    expect(b.jar.size).toBe(0)
    expect(s.getItem('sb-auth')).toBeNull()
  })

  it('leva a sessão antiga do localStorage para o cookie e tira de lá', () => {
    b.ls.set('sb-auth', '{"antiga":true}')
    const s = sharedCookieStorage('exemplo.com.br')
    expect(s.getItem('sb-auth')).toBe('{"antiga":true}')
    expect(b.ls.has('sb-auth')).toBe(false)
    expect(readChunks(document.cookie, 'sb-auth')).toBe('{"antiga":true}')
  })

  it('o cookie (comum a todos os subdomínios) vale mais que o localStorage', () => {
    const s = sharedCookieStorage('exemplo.com.br')
    s.setItem('sb-auth', '{"nova":true}')
    b.ls.set('sb-auth', '{"antiga":true}')
    expect(s.getItem('sb-auth')).toBe('{"nova":true}')
    s.removeItem('sb-auth')
    expect(b.ls.has('sb-auth')).toBe(false) // sair não ressuscita a sessão antiga
  })
})
