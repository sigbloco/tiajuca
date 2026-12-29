import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { readBrandOrDefault } from '@/core/brand'
import { holdStage } from '@/core/loadingStage'
import { applyTheme } from '@/core/theme'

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

// Guarda a logo no aparelho já na abertura do app, se ainda não estiver lá (quem a usa é o public/boot.js).
if (typeof window !== 'undefined') {
  const logo = readBrandOrDefault().logo_path
  if (logo && !readCachedLogo(logo)) void cacheLogo(logo)
}

/**
 * Tela de carregando: a logo e os raios do cabeçalho do site, no mesmo lugar. O desenho é um só e fica fora do React
 * (`public/boot.js`, via `holdStage`): trocar de etapa não recria nada. "children" entra embaixo da logo.
 * `overlay`: entra em fade por cima do site, que ainda está à vista (não mexe nas cores da página de baixo).
 */
export function LoadingScreen({ children, overlay = false }: { children?: ReactNode; overlay?: boolean }) {
  useLayoutEffect(() => {
    if (!overlay) applyTheme(readBrandOrDefault().theme, { cache: false })
    return holdStage(overlay)
  }, [])
  return (
    <div role="status" aria-live="polite" aria-label="Carregando" className={overlay ? undefined : 'min-h-screen'}>
      {children && <div className="fixed inset-x-0 top-52 z-[61] px-4 text-center">{children}</div>}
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
        <div className="mx-auto max-w-sm space-y-2 rounded-2xl bg-card p-4 text-card-foreground shadow-card">
          <p>Está demorando mais que o normal.</p>
          <button type="button" className="rounded-lg border border-border px-4 py-2 font-semibold hover:bg-muted" onClick={() => window.location.reload()}>Recarregar a página</button>
        </div>
      )}
    </LoadingScreen>
  )
}
