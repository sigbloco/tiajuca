import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { OrgLogo } from '@/components/shared/OrgLogo'
import { applyTheme } from '@/core/theme'
import { readBrand } from '@/modules/auth/AuthLayout'
import { RaysBackdrop } from '@/modules/site/Rays'

/** Tempo mínimo da tela de carregando na abertura do app. */
export const LOADING_MS = 2000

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
  const logo = readBrand()?.logo_path
  if (logo && !readCachedLogo(logo)) { new Image().src = logo; brandLogo(logo) }
}

/**
 * Um "carregamento" só, mesmo quando uma tela de carregando dá lugar a outra (rotas → moldura do app):
 * o tempo mínimo conta do começo. Depois de um tempo sem nenhuma na tela, o próximo começa do 0.
 */
let started: number | null = null
let mounted = 0
let lastGone = 0
const HANDOFF_MS = 400
function loadingStart(): number {
  const now = performance.now()
  if (started === null || (mounted === 0 && now - lastGone > HANDOFF_MS)) started = now
  return started
}

/** Começo do giro dos raios (abertura do app): cada tela de carregando nova continua do mesmo ângulo, em vez de voltar ao começo. */
const raysStart = typeof performance !== 'undefined' ? performance.now() : 0

/** Vale por carga da página: ao recarregar volta a valer; ao navegar dentro do app, não. */
let splashShown = false

/** Na abertura do app, segura a tela de carregando por um tempo mínimo (no máximo 2 s desde que ela apareceu). */
export function useSplashHold(ms = LOADING_MS): boolean {
  const [hold, setHold] = useState(!splashShown)
  useEffect(() => {
    if (!hold) return
    const left = Math.max(0, loadingStart() + ms - performance.now())
    const t = setTimeout(() => { splashShown = true; setHold(false) }, left)
    return () => clearTimeout(t)
  }, [hold, ms])
  return hold
}

/**
 * Tela de carregando, centralizada: só a logo do bloco (a última conhecida, guardada no aparelho) com raios na cor do bloco
 * saindo do centro dela. "children" entra embaixo.
 */
export function LoadingScreen({ children }: { children?: ReactNode }) {
  const brand = readBrand()
  useLayoutEffect(() => { if (brand?.theme) applyTheme(brand.theme) }, [])
  useEffect(() => {
    loadingStart()
    mounted++
    return () => { mounted--; lastGone = performance.now() }
  }, [])
  const logo = useMemo(() => brandLogo(brand?.logo_path), [brand?.logo_path])
  // Os raios são criados uma vez por tela.
  const rays = useMemo(() => <RaysBackdrop count={9} opacity={100} color="rgb(var(--primary))" animate speed={8} phaseMs={performance.now() - raysStart} />, [])
  return (
    <div role="status" aria-live="polite" aria-label="Carregando" className="relative flex min-h-screen flex-col items-center justify-center gap-5 overflow-hidden p-6 text-center" style={{ backgroundColor: 'rgb(var(--secondary))' }}>
      {/* Fundo na cor secundária (100%) e 9 raios na cor principal, em SVG (bordas lisas), saindo do centro da logo. */}
      <div className="relative h-20 w-20">
        {rays}
        {brand && <OrgLogo name={brand.name} logoPath={logo} className="relative h-20 w-20" />}
      </div>
      {children && <div className="relative">{children}</div>}
    </div>
  )
}
