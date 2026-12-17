// Endereços da instância: o site, a loja, a área dos integrantes e as fotos ficam cada um no seu subdomínio
// (ex.: www.tiajuca.com.br, loja.tiajuca.com.br, integrantes.tiajuca.com.br, fotos.tiajuca.com.br; o de fotos é opcional). Os nomes vêm do build (.env.production).
// Sem eles (ou em localhost) tudo funciona como antes, num endereço só: /<slug>/loja, /<slug>/presenca etc.

export type Area = 'site' | 'shop' | 'members' | 'photos' | 'legacy'
export interface HostConfig { site: string; shop: string; members: string; photos?: string; slug: string }

const env = import.meta.env as Record<string, string | undefined>
export const HOSTS: HostConfig | null = env.VITE_SITE_HOST && env.VITE_SHOP_HOST && env.VITE_MEMBERS_HOST
  ? { site: env.VITE_SITE_HOST, shop: env.VITE_SHOP_HOST, members: env.VITE_MEMBERS_HOST, photos: env.VITE_PHOTOS_HOST || undefined, slug: env.VITE_DEFAULT_ORG_SLUG ?? '' }
  : null

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/
/** Endereços antigos de login: hoje o login fica na área dos integrantes. */
const AUTH_PATHS = new Set(['entrar', 'cadastro', 'verifique-seu-email', 'recuperar-senha', 'redefinir-senha'])

/** Qual parte do sistema este endereço mostra. "legacy": tudo num endereço só (localhost, workers.dev, sem configuração). */
export function areaOf(hostname: string, cfg: HostConfig | null): Area {
  if (!cfg) return 'legacy'
  if (hostname === cfg.shop) return 'shop'
  if (hostname === cfg.members) return 'members'
  if (cfg.photos && hostname === cfg.photos) return 'photos'
  if (hostname === cfg.site) return 'site'
  return 'legacy'
}

function hostFor(area: Exclude<Area, 'legacy'>, cfg: HostConfig): string {
  return area === 'shop' ? cfg.shop : area === 'members' ? cfg.members : area === 'photos' && cfg.photos ? cfg.photos : cfg.site
}

/**
 * Para onde vai quem abre `path` (com ?busca e #fragmento) neste endereço; null = fica onde está.
 * Leva os links do formato antigo (/<slug>/loja/..., /<slug>/...) e os endereços não oficiais (workers.dev, www) para o subdomínio certo,
 * então links divulgados, e-mails já enviados e o retorno de pagamento continuam funcionando.
 */
export function hostRedirect(hostname: string, path: string, cfg: HostConfig | null): string | null {
  if (!cfg || LOCAL.test(hostname)) return null
  const area = areaOf(hostname, cfg)
  const cut = path.search(/[?#]/)
  const pathname = cut < 0 ? path : path.slice(0, cut)
  const tail = cut < 0 ? '' : path.slice(cut)
  const segs = pathname.split('/').filter(Boolean)
  let target: Exclude<Area, 'legacy'> = area === 'legacy' ? 'site' : area
  let to = pathname
  if (cfg.slug && segs[0] === cfg.slug) {
    if (segs[1] === 'loja') { target = 'shop'; to = `/${segs.slice(2).join('/')}` }
    else if (segs[1] === 'fotos') { if (cfg.photos) { target = 'photos'; to = '/' } else target = 'site' }
    else { target = 'members'; to = `/${segs.slice(1).join('/')}` }
  } else if (segs[0] === 'f' || segs[0] === 'site' || (segs[0] === 'privacidade' && target !== 'shop')) { // a loja tem o seu próprio aviso
    target = 'site'
  } else if (AUTH_PATHS.has(segs[0] ?? '') || (segs.length === 0 && target === 'site' && /[?&]entrar(=|&|#|$)/.test(tail))) {
    // O login dos integrantes fica no subdomínio deles (a sessão vale só para o endereço em que se entrou).
    if (target !== 'members' || segs[0] !== 'entrar') return `https://${cfg.members}/entrar`
  }
  if (target === area && to === pathname) return null
  return `https://${hostFor(target, cfg)}${to}${tail}`
}

const here = (): Area => areaOf(window.location.hostname, HOSTS)
/** A parte do sistema que este endereço mostra. */
export const currentArea = here

/** Endereço de uma página em outra parte do sistema: caminho simples quando é o mesmo endereço, URL completa quando é outro subdomínio. */
function urlFor(target: Exclude<Area, 'legacy'>, legacyPath: string, path: string, absolute = false): string {
  const area = here()
  if (area === 'legacy' || !HOSTS) return absolute ? `${window.location.origin}${legacyPath}` : legacyPath
  if (area === target && !absolute) return path
  return `https://${hostFor(target, HOSTS)}${path}`
}

/** Página inicial do site público. */
export const siteHome = () => urlFor('site', '/site', '/')
/** Página do site (ex.: /f/<slug>/<form>). `absolute`: para copiar e divulgar. */
export const siteUrl = (path: string, absolute = false) => urlFor('site', path, path, absolute)
/** Página de fotos (álbuns públicos): raiz do subdomínio de fotos, ou /<slug>/fotos no site. */
export const photosUrl = (slug: string) => (HOSTS?.photos ? urlFor('photos', `/${slug}/fotos`, '/') : urlFor('site', `/${slug}/fotos`, `/${slug}/fotos`))
/** Página da loja; `rest` começa com "/" (ex.: "/produto/camisa") ou é vazio. */
export const shopUrl = (slug: string, rest = '') => urlFor('shop', `/${slug}/loja${rest}`, rest || '/')
/** Página da área dos integrantes; `rest` começa com "/" ou é vazio. */
export const membersUrl = (slug: string, rest = '', absolute = false) => urlFor('members', `/${slug}${rest}`, rest || '/', absolute)

/** Prefixo dos caminhos da área dos integrantes: "" no subdomínio dela, "/<slug>" no endereço único. */
export const orgBase = (slug: string | undefined) => (here() === 'members' ? '' : `/${slug ?? ''}`)
/** Prefixo dos caminhos da loja: "" no subdomínio dela, "/<slug>/loja" no endereço único. */
export const shopBase = (slug: string) => (here() === 'shop' ? '' : `/${slug}/loja`)
/** Caminho do prefixo como destino de link (o prefixo vazio é a raiz). */
export const homeOf = (base: string) => base || '/'
/** Destino fora do app de uma página só (outro subdomínio)? */
export const isExternal = (to: string) => /^https?:\/\//.test(to)
