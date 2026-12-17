import { describe, expect, it, vi } from 'vitest'
import { retryPublicWithoutLogin } from './supabase'

const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const base = 'https://x.supabase.co/rest/v1/rpc/'
const init = { method: 'POST', body: '{"p_slug":"bloco"}', headers: { Authorization: 'Bearer token-recusado', apikey: 'k' } }

describe.skipIf(!key)('leitura pública com login recusado', () => {
  it('repete sem o login quando o banco recusa (401)', async () => {
    const ok = new Response('{}', { status: 200 })
    const doFetch = vi.fn(async () => ok)
    const res = await retryPublicWithoutLogin(`${base}get_public_site`, init, new Response('', { status: 401 }), doFetch)
    expect(res).toBe(ok)
    const sent = doFetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(new Headers(sent[1].headers).get('Authorization')).toBe(`Bearer ${key}`)
    expect(sent[1].body).toBe(init.body)
  })

  it('não repete consultas que não são públicas nem respostas que não são 401', async () => {
    const doFetch = vi.fn(async () => new Response('{}'))
    const denied = new Response('', { status: 401 })
    expect(await retryPublicWithoutLogin(`${base}shop_my_contact`, init, denied, doFetch)).toBe(denied)
    expect(await retryPublicWithoutLogin(`${base}get_public_site_x`, init, denied, doFetch)).toBe(denied)
    const fine = new Response('{}', { status: 200 })
    expect(await retryPublicWithoutLogin(`${base}get_public_site`, init, fine, doFetch)).toBe(fine)
    expect(doFetch).not.toHaveBeenCalled()
  })

  it('não repete se já foi sem login', async () => {
    const doFetch = vi.fn(async () => new Response('{}'))
    const denied = new Response('', { status: 401 })
    const anon = { ...init, headers: { Authorization: `Bearer ${key}` } }
    expect(await retryPublicWithoutLogin(`${base}get_public_site`, anon, denied, doFetch)).toBe(denied)
    expect(doFetch).not.toHaveBeenCalled()
  })
})
