import type { OrgTheme } from './theme'

/** Identidade pública do bloco (nome, logo e cores): o que a tela de carregando e a de login mostram de cara. */
export interface BrandInfo {
  name: string
  short_name?: string | null
  logo_path: string | null
  theme: OrgTheme
}

/**
 * Identidade-reserva desta instância (Cordão da Tia Juca), para a primeira visita a cada endereço, quando o aparelho
 * ainda não guardou nada: sem ela, a tela de carregando sai em cinza (as cores-padrão do sistema são neutras).
 * Valor da instância: ao montar o sistema para outro bloco, troque junto com `index.html`, manifest e `public/brand`.
 */
export const INSTANCE_BRAND: BrandInfo = {
  name: 'Cordão da Tia Juca',
  short_name: 'Tia Juca',
  logo_path: '/brand/tiajuca.svg',
  theme: {
    shop: { header: '#FFED00', primary: '#E2301D', secondary: '#FFED00', background: '#FFF5D7', headerText: '#E2301D' },
    site: { header: '#E2301D', primary: '#E2301D', secondary: '#FFED00', background: '#FFED00', headerText: '#FFED00' },
    extras: { shop: ['#FFFFFF'], site: [] },
    palette: ['#E2301D', '#FFED00', '#1C1C14', '#E5E7EB', '#FFF5D7'],
  } as OrgTheme,
}

const BRAND_KEY = 'sigbloco:brand'

/** Identidade guardada no aparelho (só dados públicos). */
export function readBrand(): BrandInfo | undefined {
  try {
    const raw = localStorage.getItem(BRAND_KEY)
    return raw ? (JSON.parse(raw) as BrandInfo) : undefined
  } catch { return undefined }
}

/** A guardada ou, na primeira visita, a reserva da instância. */
export function readBrandOrDefault(): BrandInfo {
  return readBrand() ?? INSTANCE_BRAND
}

/** Guarda nome, logo e cores do bloco no aparelho: a tela de carregando mostra tudo de cara na próxima vez. */
export function cacheBrand(org: BrandInfo) {
  try {
    localStorage.setItem(BRAND_KEY, JSON.stringify({ name: org.name, short_name: org.short_name ?? null, logo_path: org.logo_path, theme: org.theme }))
  } catch { /* sem armazenamento: só não lembra */ }
}
