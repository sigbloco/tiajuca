import { afterEach, describe, expect, it, vi } from 'vitest'
import { REAL_IDENTITY, setViewAsHeader, viewAsFetch } from './supabase'

const sent = () => (globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1) as [string, RequestInit]

describe('"ver como": cabeçalho nas consultas ao banco', () => {
  afterEach(() => { setViewAsHeader(null); vi.restoreAllMocks() })
  const mock = () => vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]'))

  it('sem pessoa escolhida, nada muda', async () => {
    mock()
    await viewAsFetch('https://x.supabase.co/rest/v1/members?select=id', { headers: { apikey: 'k' } })
    expect(new Headers(sent()[1].headers).has('x-view-as')).toBe(false)
  })
  it('com pessoa escolhida, leitura e RPC levam o cabeçalho; auth e funções não', async () => {
    mock(); setViewAsHeader('m-1')
    await viewAsFetch('https://x.supabase.co/rest/v1/members?select=id', { headers: { apikey: 'k' } })
    expect(new Headers(sent()[1].headers).get('x-view-as')).toBe('m-1')
    await viewAsFetch('https://x.supabase.co/rest/v1/rpc/attendance_grid', { method: 'POST', headers: {} })
    expect(new Headers(sent()[1].headers).get('x-view-as')).toBe('m-1')
    await viewAsFetch('https://x.supabase.co/auth/v1/user', { headers: {} })
    expect(new Headers(sent()[1].headers).has('x-view-as')).toBe(false)
  })
  it('identidade real: sem cabeçalho e o marcador não vai ao servidor', async () => {
    mock(); setViewAsHeader('m-1')
    await viewAsFetch('https://x.supabase.co/rest/v1/rpc/get_my_memberships', { method: 'POST', headers: { [REAL_IDENTITY[0]]: REAL_IDENTITY[1] } })
    const h = new Headers(sent()[1].headers)
    expect(h.has('x-view-as')).toBe(false)
    expect(h.has(REAL_IDENTITY[0])).toBe(false)
  })
  it('gravação direta em tabela é barrada sem ir ao servidor', async () => {
    const f = mock(); setViewAsHeader('m-1')
    const res = await viewAsFetch('https://x.supabase.co/rest/v1/members?id=eq.1', { method: 'PATCH', headers: {}, body: '{}' })
    expect(res.status).toBe(403)
    expect((await res.json()).message).toMatch(/ver como/)
    expect(f).not.toHaveBeenCalled()
  })
})
