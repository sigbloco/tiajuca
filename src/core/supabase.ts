import { createClient } from '@supabase/supabase-js'
import { sharedCookieStorage } from './authStorage'
import { authCookieDomain } from './hosts'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && anonKey)

// "Ver como" fiel: com uma pessoa escolhida, as consultas ao banco levam o cabeçalho x-view-as e o banco responde como ela
// (só aceita de Titular/Direção, e só para leitura). Consultas que precisam do usuário real marcam REAL_IDENTITY.
let viewAsMember: string | null = null
export function setViewAsHeader(memberId: string | null) { viewAsMember = memberId }
/** Cabeçalho que pede a identidade real numa consulta (ex.: a própria barra do "ver como"). Não chega ao servidor. */
export const REAL_IDENTITY: [string, string] = ['x-view-as-skip', '1']
export const VIEW_AS_READ_ONLY = 'No modo “ver como” nada é gravado. Saia da visualização para salvar.'

/**
 * Leituras públicas (site, fotos, loja, formulário): funcionam sem login. Se o login guardado no aparelho for recusado pelo banco
 * (encerrado em outro aparelho, conta removida), a consulta é repetida sem ele, em vez de o site inteiro ficar sem carregar.
 */
const PUBLIC_READS = ['get_public_site', 'get_public_albums', 'get_public_org', 'get_public_form', 'shop_get_public_store']
const isPublicRead = (href: string) => PUBLIC_READS.some((name) => new RegExp(`/rest/v1/rpc/${name}(?:[?#]|$)`).test(href))

export async function retryPublicWithoutLogin(href: string, init: RequestInit | undefined, res: Response, doFetch: typeof fetch = fetch): Promise<Response> {
  if (res.status !== 401 || !anonKey || !isPublicRead(href)) return res
  const headers = new Headers(init?.headers)
  if (headers.get('Authorization') === `Bearer ${anonKey}`) return res
  headers.set('Authorization', `Bearer ${anonKey}`)
  return doFetch(href, { ...init, headers })
}

export const viewAsFetch: typeof fetch = (input, init) => {
  const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (!href.includes('/rest/v1/')) return fetch(input, init)
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  const real = headers.has(REAL_IDENTITY[0])
  headers.delete(REAL_IDENTITY[0])
  if (viewAsMember && !real) {
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    // Gravar direto numa tabela: barrado aqui mesmo (as RPCs que gravam, o banco recusa).
    if (method !== 'GET' && method !== 'HEAD' && !href.includes('/rest/v1/rpc/')) {
      return Promise.resolve(new Response(JSON.stringify({ code: '42501', message: VIEW_AS_READ_ONLY, details: null, hint: null }), { status: 403, headers: { 'Content-Type': 'application/json' } }))
    }
    headers.set('x-view-as', viewAsMember)
  }
  const sent = { ...init, headers }
  if (!isPublicRead(href)) return fetch(input, sent)
  return fetch(href, sent).then((res) => retryPublicWithoutLogin(href, sent, res))
}

// Somente a chave pública. A segurança real está nas políticas RLS do banco.
// Com subdomínios, o login fica em cookies do domínio comum: quem entrou na área dos integrantes já entra logado na loja, no site e nas fotos.
const cookieDomain = authCookieDomain()
export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, ...(cookieDomain ? { storage: sharedCookieStorage(cookieDomain) } : {}) },
  global: { fetch: viewAsFetch },
})

export const DEFAULT_ORG_SLUG = (import.meta.env.VITE_DEFAULT_ORG_SLUG as string | undefined) ?? ''
