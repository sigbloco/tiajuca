import { LogoWithRays } from './Rays'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Images, LogIn, Newspaper, ShoppingBag } from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { LoginPopup } from '@/modules/auth/LoginPopup'
import { useMemberships } from '@/core/organization'
import { LoadingPage } from '@/components/shared/LoadingScreen'
import { currentArea, hasMembersHint, isExternal, membersUrl, photosUrl, shopUrl, siteUrl } from '@/core/hosts'
import { dropStage, holdStageForImage, saveStageConfig, stageEntered, type StageConfig } from '@/core/loadingStage'
import { DEFAULT_ORG_SLUG, supabase } from '@/core/supabase'
import type { OrgTheme } from '@/core/theme'
import { areaOverrides, mix, resolveColors } from '@/core/themeModel'
import { useAreaTheme } from '@/core/useAreaTheme'
import { applyBrandToDocument } from '@/modules/auth/AuthLayout'
import { useAuth } from '@/core/auth'
import { imageUrl } from '@/modules/shop/admin/service'
import { LINK_KINDS, hrefOf, textOn, youtubeId, type SiteLink, type SiteVideo } from './links'

export interface PublicSite {
  org: { slug: string; name: string; short_name: string; logo_path: string | null; theme: OrgTheme }
  site: {
    headline?: string | null; description?: string | null; photo_url?: string | null; links?: SiteLink[]; videos?: SiteVideo[]
    enrollment_label?: string; shop_label?: string; login_label?: string; show_shop?: boolean; show_rays?: boolean; rays_animate?: boolean; rays_count?: number; rays_opacity?: number; rays_rotation?: number; rays_color?: string | null; rays_full?: boolean; rays_speed?: number; rays_outline?: boolean; rays_outline_color?: string | null; show_enrollment?: boolean; show_login?: boolean; menu_construction?: string[]; show_albums?: boolean; albums_label?: string; show_release?: boolean; release_label?: string; release_url?: string | null; shake_button?: 'enrollment' | 'shop' | 'login' | 'albums' | 'release' | null; menu_order?: string[]; hide_headline?: boolean; header_color?: string | null; page_color?: string | null
  }
  shop_product?: { slug: string; name: string; image_path: string | null } | null
  open_forms: { slug: string; title: string }[]
}

export function usePublicSite(slug: string) {
  return useQuery({
    queryKey: ['public-site', slug],
    enabled: Boolean(slug),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_site', { p_slug: slug })
      if (error) throw error
      return data as PublicSite | null
    },
  })
}

const safeBack = (b: string | null) => (b && b.startsWith('/') && !b.startsWith('//') ? b : '/')
/** Botão do menu. Em construção, vira texto desabilitado (sem link, nem pelo teclado). */
function Under({ on, to, href, className, children }: { on: boolean; to?: string; href?: string; className: string; children: React.ReactNode }) {
  if (on) return <span aria-disabled className={`${className} pointer-events-none opacity-70`}>{children}</span>
  if (to) return <Link to={to} className={className}>{children}</Link>
  return <a href={href} target="_blank" rel="noreferrer noopener" className={className}>{children}</a>
}
/** O cabeçalho do site, com as cores já resolvidas, para o fundo de carregando. */
function stageConfigOf({ org, site }: PublicSite): StageConfig {
  const colors = resolveColors(org.theme, 'site')
  const hero = areaOverrides(org.theme, 'site').header ?? null
  const full = !!site.show_rays && !!site.rays_full
  const outline = site.rays_outline ?? true
  return {
    bg: full ? colors.background : hero ?? colors.primary, backing: hero ?? colors.primary,
    color: site.rays_color || (full ? hero : null) || colors.secondary, outline: outline ? site.rays_outline_color || colors.secondary : null,
    on: !!site.show_rays, count: site.rays_count ?? 16, opacity: site.rays_opacity ?? 100, rotation: site.rays_rotation ?? 0,
    animate: !!site.rays_animate, speed: site.rays_speed ?? 4, logo: site.photo_url || org.logo_path,
  }
}
const pill = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-center font-display text-lg font-bold shadow-card transition hover:-translate-y-0.5 hover:shadow-lg'

/** Página inicial pública do bloco, no estilo "link na bio": foto, descrição, redes, menu e vídeos. Tudo vem do banco. */
export function LandingPage() {
  const { data, isLoading, isError } = usePublicSite(DEFAULT_ORG_SLUG)
  const { session } = useAuth()
  const [shown, setShown] = useState(5)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [loginOpen, setLoginOpen] = useState(params.has('entrar'))
  const closeLogin = (o: boolean) => { setLoginOpen(o); if (!o && params.has('entrar')) { params.delete('entrar'); params.delete('voltar'); setParams(params, { replace: true }) } }
  const { data: mine } = useMemberships()
  // Indo para a área dos integrantes: a tela de carregando entra em fade por cima do site (a logo é a mesma, no mesmo lugar) e só então a página troca.
  const [leavingTo, setLeavingTo] = useState<string | null>(null)
  useEffect(() => {
    if (!leavingTo) return
    let live = true
    void stageEntered().then(() => { if (!live) return; if (isExternal(leavingTo)) window.location.assign(leavingTo); else navigate(leavingTo) })
    return () => { live = false }
  }, [leavingTo])
  // Voltar do navegador pode devolver o site como estava ao sair: tira a tela de carregando.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) { setLeavingTo(null); dropStage() } }
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])
  const leave = (e: MouseEvent, to: string) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return // abrir em outra aba segue normal
    e.preventDefault()
    setLeavingTo(to)
  }
  // Com subdomínios, o login vale em todos (cookie do domínio comum): logado como integrante (ou com o aviso de login deste aparelho)
  // o botão leva direto para a área; sem isso, abre a janela, e o Google devolve a pessoa já logada na área (na página pedida, se veio de lá).
  const split = currentArea() !== 'legacy'
  const goStraight = split ? hasMembersHint() || !!(session && mine?.length) : !!(session && mine?.length)
  const loginReturn = split ? membersUrl(DEFAULT_ORG_SLUG, safeBack(params.get('voltar')).replace(/^\/$/, ''), true) : params.get('voltar') ? safeBack(params.get('voltar')) : `/${DEFAULT_ORG_SLUG}`
  useEffect(() => {
    if (!data) return
    applyBrandToDocument({ name: data.org.name, logo_path: data.org.logo_path })
  }, [data])

  // O site só aparece com a logo do cabeçalho pronta para desenhar.
  const headerRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => holdStageForImage(headerRef.current?.querySelector('img')), [!!data])

  // O carregando (de todos os subdomínios) repete este cabeçalho: mesmos raios, cores e logo.
  useEffect(() => { if (data) saveStageConfig(stageConfigOf(data)) }, [data])

  // Cores da página inicial: as gerais + as de Interface → Site. Ao sair, voltam as gerais.
  useAreaTheme(data?.org.theme, 'site', data?.org)

  if (isLoading) return <LoadingPage /> // a mesma tela de carregando da abertura (sem piscar para esqueletos cinza)
  if (isError || !data) {
    return <main className="mx-auto max-w-md px-4 py-16 text-center"><button type="button" onClick={() => setLoginOpen(true)} className="font-semibold text-primary underline">Entrar</button><LoginPopup open={loginOpen} onOpenChange={closeLogin} returnTo={loginReturn} closeOnSession={!split} /></main>
  }
  const { org, site } = data
  const slug = org.slug
  const links = (site.links ?? []).filter((l) => !l.hidden && l.kind in LINK_KINDS).map((l) => ({ l, href: hrefOf(l) })).filter((x): x is { l: SiteLink; href: string } => !!x.href)
  const videos = (site.videos ?? []).map((v) => ({ v, id: youtubeId(v.url) })).filter((x): x is { v: SiteVideo; id: string } => !!x.id)
  // "Em construção": o botão aparece com a etiqueta e não abre (exceto o de entrada, que a direção ainda precisa usar).
  const under = (k: string) => (site.menu_construction ?? []).includes(k)
  const chip = <span className="ml-2 rounded-full bg-foreground/10 px-2 py-0.5 text-xs font-bold">em construção</span>
  const photo = site.photo_url || org.logo_path
  // Fundo do topo: só a cor escolhida para o Site (sem ela, usa a cor principal).
  // Fundo da foto do produto: o mesmo cinza ("muted") da página do produto na loja, calculado com as cores da loja.
  const shopColors = resolveColors(org.theme, 'shop')
  const shopMuted = shopColors.background ? mix(shopColors.background, shopColors.text ?? textOn(shopColors.background), 0.07) : undefined
  const heroColor = areaOverrides(org.theme, 'site').header ?? null

  const full = !!site.show_rays && !!site.rays_full
  return (
    <main className={`relative min-h-screen bg-background pb-16 text-foreground ${full ? "overflow-clip" : ""}`}>
      {leavingTo && <LoadingPage overlay />}
      {/* Topo fixo: a página rola por cima dele. */}
      <header ref={headerRef} className={`sticky top-0 px-4 pb-20 pt-10 text-center ${full ? "" : "overflow-hidden"} ${full ? "" : heroColor ? "" : "bg-primary text-primary-foreground"}`} style={heroColor ? { backgroundColor: full ? undefined : heroColor, color: areaOverrides(org.theme, 'site').headerText ?? textOn(heroColor) } : undefined}>
        <LogoWithRays rays={{ on: site.show_rays, count: site.rays_count, opacity: site.rays_opacity, rotation: site.rays_rotation, color: site.rays_color || (full ? heroColor : null), animate: site.rays_animate, speed: site.rays_speed, outline: site.rays_outline, outlineColor: site.rays_outline_color }} backing={heroColor ?? 'rgb(var(--primary))'} name={org.name} logoPath={photo} wholePage={full} />
        <h1 className={site.hide_headline || site.show_rays ? 'sr-only' : 'relative mt-4 font-display text-3xl font-extrabold'}>{site.headline || org.name}</h1>
      </header>

      <div className="relative z-10 -mt-12 mx-auto max-w-md space-y-5 px-4">
        {(site.description || links.length > 0) && (
          <section className="space-y-4 rounded-3xl bg-card p-5 text-center shadow-card">
            {site.description && <p className="whitespace-pre-wrap text-base leading-relaxed">{site.description}</p>}
            {links.length > 0 && (
              <ul className="flex flex-wrap justify-center gap-3" aria-label="Redes sociais e contatos">
                {links.map(({ l, href }, i) => (
                  <li key={i}>
                    <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer noopener" title={l.label || LINK_KINDS[l.kind].label}
                      aria-label={l.label || LINK_KINDS[l.kind].label}
                      className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-card transition hover:scale-105">
                      {LINK_KINDS[l.kind].icon('h-6 w-6')}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <nav className="space-y-3" aria-label="Menu">
          {[...(site.menu_order ?? []), 'enrollment', 'shop', 'albums', 'release', 'login'].filter((k, i, all) => all.indexOf(k) === i).map((k) => (
            <Fragment key={k}>
              {k === 'enrollment' && site.show_enrollment !== false && data.open_forms.length === 0 && (
                <span aria-disabled className={`${pill} pointer-events-none bg-secondary text-secondary-foreground opacity-70`}>
                  <ClipboardList className="h-5 w-5" /> {site.enrollment_label || 'Inscrições'}{under('enrollment') && chip}
                </span>
              )}
              {k === 'enrollment' && site.show_enrollment !== false && data.open_forms.map((f) => (
                <Under key={f.slug} on={under('enrollment')} to={`/f/${slug}/${f.slug}`} className={`${pill} bg-secondary text-secondary-foreground ${site.shake_button === 'enrollment' ? 'animate-attention trim-ring' : ''}`}>
                  <ClipboardList className="h-5 w-5" /> {data.open_forms.length === 1 ? (site.enrollment_label || f.title) : f.title}{under('enrollment') && chip}
                </Under>
              ))}
              {k === 'shop' && site.show_shop !== false && data.shop_product && !under('shop') && (
                <Link to={shopUrl(slug, `/produto/${data.shop_product.slug}`)}
                  className={`flex w-full items-center gap-3 overflow-hidden rounded-3xl bg-card p-2 pr-5 text-left font-display text-lg font-bold text-foreground shadow-card transition hover:-translate-y-0.5 hover:shadow-lg`}>
                  {data.shop_product.image_path
                    ? <img src={imageUrl(data.shop_product.image_path)} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-contain" style={{ backgroundColor: shopMuted }} />
                    : <ShoppingBag className="mx-4 h-8 w-8 shrink-0" aria-hidden />}
                  <span className="min-w-0 flex-1 leading-tight">{data.shop_product.name}</span>
                </Link>
              )}
              {k === 'shop' && site.show_shop !== false && (
                <Under on={under('shop')} to={shopUrl(slug)} className={`${pill} bg-card text-foreground ${site.shake_button === 'shop' ? 'animate-attention trim-ring' : ''}`}><ShoppingBag className="h-5 w-5" /> {site.shop_label || 'Loja'}{under('shop') && chip}</Under>
              )}
              {k === 'albums' && site.show_albums !== false && (
                <Under on={under('albums')} to={photosUrl(slug)} className={`${pill} bg-card text-foreground ${site.shake_button === 'albums' ? 'animate-attention trim-ring' : ''}`}><Images className="h-5 w-5" /> {site.albums_label || 'Fotos'}{under('albums') && chip}</Under>
              )}
              {k === 'release' && site.show_release !== false && site.release_url && (
                <Under on={under('release')} href={site.release_url} className={`${pill} bg-card text-foreground ${site.shake_button === 'release' ? 'animate-attention trim-ring' : ''}`}><Newspaper className="h-5 w-5" /> {site.release_label || 'Release'}{under('release') && chip}</Under>
              )}
              {k === 'login' && site.show_login !== false && (goStraight
                ? <Link to={membersUrl(mine?.[0]?.slug ?? slug)} onClick={(e) => leave(e, membersUrl(mine?.[0]?.slug ?? slug))} className={`${pill} bg-card text-foreground ${site.shake_button === 'login' ? 'animate-attention trim-ring' : ''}`}><LogIn className="h-5 w-5" /> {site.login_label || 'Área dos integrantes'}</Link>
                : <button type="button" onClick={() => setLoginOpen(true)} className={`${pill} bg-card text-foreground ${site.shake_button === 'login' ? 'animate-attention trim-ring' : ''}`}><LogIn className="h-5 w-5" /> {site.login_label || 'Área dos integrantes'}</button>)}
            </Fragment>
          ))}
        </nav>

        {videos.length > 0 && (
          <section className="space-y-4" aria-label="Vídeos">
            {videos.slice(0, shown).map(({ v, id }) => (
              <figure key={id} className="overflow-hidden rounded-2xl border-2 border-border bg-card shadow-card">
                <div className="aspect-video bg-muted">
                  <iframe className="h-full w-full" loading="lazy" src={`https://www.youtube-nocookie.com/embed/${id}`} title={v.title || 'Vídeo do YouTube'}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
                </div>
                {v.title && <figcaption className="border-t-2 border-border px-3 py-2 text-center text-sm font-semibold">{v.title}</figcaption>}
              </figure>
            ))}
            {videos.length > shown && (
              <button type="button" onClick={() => setShown((n) => n + 5)} className="min-h-11 w-full rounded-full border-2 border-border bg-card px-5 font-semibold shadow-card hover:bg-muted">Ver mais {Math.min(5, videos.length - shown)}</button>
            )}
          </section>
        )}

        <footer className="space-y-1 pt-4 text-center text-xs text-muted-foreground"><p>{org.name}</p><p><Link to={siteUrl('/privacidade')} className="hover:underline">Política de privacidade</Link></p></footer>
      </div>
      <LoginPopup open={loginOpen} onOpenChange={closeLogin} returnTo={loginReturn} closeOnSession={!split} onSignedIn={() => { const b = params.get('voltar'); if (b) navigate(safeBack(b), { replace: true }) }} />
    </main>
  )
}
