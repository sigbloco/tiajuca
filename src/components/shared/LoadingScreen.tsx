import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { OrgLogo } from '@/components/shared/OrgLogo'
import { readBrandOrDefault } from '@/core/brand'
import { applyTheme, varsForArea } from '@/core/theme'
import { RaysBackdrop } from '@/modules/site/Rays'

/**
 * Logo guardada no próprio aparelho (como imagem embutida, `data:`), para a tela de carregando mostrá-la na hora,
 * sem esperar a rede nem depender do cache do navegador. Vale enquanto a logo do bloco não muda de endereço.
 */
const LOGO_KEY = 'sigbloco:brand-logo'
const LOGO_MAX_CHARS = 1_500_000

function readCachedLogo(src: string): string | undefined {
  try {
    const raw = localStorage.getItem(LOGO_KEY)
    if (!raw) return undefined
    const saved = JSON.parse(raw) as { src?: string; data?: string }
    return saved.src === src && saved.data ? saved.data : undefined
  } catch { return undefined }
}

async function cacheLogo(src: string) {
  try {
    const res = await fetch(src)
    if (!res.ok) return
    const blob = await res.blob()
    if (!blob.type.startsWith('image/')) return
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => reject(r.error)
      r.readAsDataURL(blob)
    })
    if (data.length > LOGO_MAX_CHARS) return
    localStorage.setItem(LOGO_KEY, JSON.stringify({ src, data }))
  } catch { /* sem rede ou sem armazenamento: usa o endereço normal */ }
}

/** Logo da tela de carregando: a guardada no aparelho, se for a mesma; se não, o endereço (e guarda para a próxima vez). */
function brandLogo(src: string | null | undefined): string | null | undefined {
  if (!src) return src
  const cached = readCachedLogo(src)
  if (cached) return cached
  if (!pending.has(src)) { pending.add(src); void cacheLogo(src) }
  return src
}
const pending = new Set<string>()

// A logo guardada começa a baixar já na abertura do app (e vai para o aparelho, se ainda não estiver lá).
if (typeof window !== 'undefined') {
  const logo = readBrandOrDefault().logo_path
  if (logo && !readCachedLogo(logo)) { new Image().src = logo; brandLogo(logo) }
}

/**
 * Velocidade dos raios. O ângulo vem do relógio (Date.now), não da abertura do app: cada tela de carregando nova, e também
 * a página seguinte (troca de subdomínio, volta do login do Google, recarregar), continua do mesmo ângulo em vez de voltar ao começo.
 */
const RAYS_SPEED = 8
const RAYS_PERIOD_MS = (720 / RAYS_SPEED) * 1000

/**
 * Tela de carregando: só a logo do bloco (a última conhecida, guardada no aparelho) com raios na cor do bloco
 * saindo do centro dela. "children" entra embaixo.
 * A logo fica no MESMO lugar e tamanho do topo do site (pt-10, h-36 w-36 em LandingPage), para não mudar de lugar entre uma tela
 * e outra. `public/boot.js` desenha esta mesma tela antes de o app abrir: mudou aqui, mude lá.
 * `overlay`: por cima do site, que ainda está à vista (não mexe nas cores nem na rolagem da página de baixo).
 */
export function LoadingScreen({ children, overlay = false }: { children?: ReactNode; overlay?: boolean }) {
  const brand = readBrandOrDefault()
  useLayoutEffect(() => { if (!overlay) applyTheme(brand.theme, { cache: false }) }, [])
  const logo = useMemo(() => brandLogo(brand.logo_path), [brand.logo_path])
  // Os raios são criados uma vez por tela.
  const rays = useMemo(() => <RaysBackdrop count={9} opacity={100} color="rgb(var(--primary))" animate speed={RAYS_SPEED} phaseMs={Date.now() % RAYS_PERIOD_MS} />, [])
  return (
    <div role="status" aria-live="polite" aria-label="Carregando" data-loading-screen={overlay ? undefined : ''} className="relative flex min-h-screen flex-col items-center gap-8 overflow-hidden px-4 pb-6 pt-10 text-center" style={{ ...(varsForArea(brand.theme, 'general') as CSSProperties), backgroundColor: 'rgb(var(--secondary))' }}>
      {/* Fundo na cor secundária (100%) e 9 raios na cor principal, em SVG (bordas lisas), saindo do centro da logo. */}
      <div className="relative h-36 w-36">
        {rays}
        <OrgLogo name={brand.name} logoPath={logo} className="relative h-36 w-36" />
      </div>
      {children && <div className="relative">{children}</div>}
    </div>
  )
}

/**
 * Página inteira carregando (rotas, login, primeira leitura da loja e do site). Todas usam esta mesma tela, para ela não piscar
 * trocando por esqueletos cinza entre uma etapa e outra. Se demorar demais, mostra uma saída (recarregar).
 */
export function LoadingPage({ overlay }: { overlay?: boolean } = {}) {
  const [slow, setSlow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(t) }, [])
  return (
    <LoadingScreen overlay={overlay}>
      {slow && (
        <div className="space-y-2 rounded-2xl bg-card p-4 text-card-foreground shadow-card">
          <p>Está demorando mais que o normal.</p>
          <button type="button" className="rounded-lg border border-border px-4 py-2 font-semibold hover:bg-muted" onClick={() => window.location.reload()}>Recarregar a página</button>
        </div>
      )}
    </LoadingScreen>
  )
}
