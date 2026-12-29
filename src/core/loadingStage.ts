import { authCookieDomain } from './hosts'

/** Fundo de carregando (logo e raios) desenhado por `public/boot.js`, fora do React: é um só, do antes de o app abrir até a página aparecer. */
interface LoadingStage { isUp: () => boolean; entered: () => Promise<void>; show: (fade?: boolean) => void; hide: (now?: boolean) => void }
declare global { interface Window { sigblocoStage?: LoadingStage } }

let holders = 0
let timer: ReturnType<typeof setTimeout> | undefined

function release() {
  clearTimeout(timer)
  // Espera um instante: entre duas etapas (uma tela de carregando sai e a seguinte entra) o fundo não pode começar a sumir.
  timer = setTimeout(() => { if (holders === 0) window.sigblocoStage?.hide() }, 60)
}

/** Mantém o fundo à vista enquanto alguém o segura. Devolve a função que solta; quando ninguém segura, ele some em fade. */
export function holdStage(fade = false): () => void {
  holders++
  window.sigblocoStage?.show(fade)
  return () => { holders--; release() }
}

/** Limite da espera por uma imagem da página (rede ruim não pode prender o site). */
const IMAGE_MAX_MS = 3000

/** Com o fundo ainda à vista, segura-o até a imagem da página estar pronta para desenhar: a página só aparece com ela no lugar. */
export function holdStageForImage(img: HTMLImageElement | null | undefined): (() => void) | undefined {
  if (!img || !window.sigblocoStage?.isUp()) return undefined
  let held = true
  const drop = holdStage()
  const done = () => { if (held) { held = false; clearTimeout(limit); drop() } }
  const limit = setTimeout(done, IMAGE_MAX_MS)
  img.decode().then(done, done)
  return done
}

/** Resolve quando o fundo já cobriu a página (hora de trocar de endereço). */
export const stageEntered = () => window.sigblocoStage?.entered() ?? Promise.resolve()

/** O app abriu: se nenhuma tela de carregando está segurando o fundo, ele some. */
export const releaseBootStage = release

/** Tira o fundo na hora (o navegador devolveu a página como estava ao sair). */
export const dropStage = () => window.sigblocoStage?.hide(true)

export interface StageConfig {
  bg?: string | null; color?: string | null; backing?: string | null; outline?: string | null
  on: boolean; count: number; opacity: number; rotation: number; animate: boolean; speed: number; logo: string | null
}

/** Guarda o visual do cabeçalho do site no domínio comum, para o carregando de todos os subdomínios sair igual (só dados públicos). */
export function saveStageConfig(c: StageConfig) {
  const domain = authCookieDomain()
  document.cookie = `sigbloco_fundo=${encodeURIComponent(JSON.stringify(c))}; path=/; max-age=31536000; SameSite=Lax${domain ? `; domain=.${domain}; Secure` : ''}`
}
