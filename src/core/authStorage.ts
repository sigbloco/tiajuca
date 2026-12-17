// Sessão do login compartilhada entre os subdomínios (site, loja, integrantes, fotos).
// Cada subdomínio tem o seu próprio localStorage: guardada só ali, a sessão de quem entrou na área dos integrantes não existia
// na loja (a pessoa aparecia deslogada). Com os subdomínios configurados, a sessão vai para cookies no domínio comum
// (ex.: .tiajuca.com.br), que todos leem. Sem domínio comum (localhost, endereço único) continua no localStorage.

/** Tamanho de cada pedaço: um cookie aceita uns 4 KB e a sessão (com os dados da conta Google) passa disso. */
export const CHUNK = 3000
const MAX_AGE = 60 * 60 * 24 * 400 // o máximo que os navegadores aceitam

/** Texto → base64url (só caracteres que um cookie aceita sem escapar). */
export function encodeValue(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeValue(encoded: string): string | null {
  try {
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
  } catch { return null }
}

/** Pedaços do valor já codificado. */
export function splitChunks(encoded: string, size = CHUNK): string[] {
  const out: string[] = []
  for (let i = 0; i < encoded.length; i += size) out.push(encoded.slice(i, i + size))
  return out.length ? out : ['']
}

/** Lê "chave.0", "chave.1"… de um document.cookie e junta, até faltar um pedaço. */
export function readChunks(cookieString: string, key: string): string | null {
  const jar = new Map<string, string>()
  for (const part of cookieString.split('; ')) {
    const i = part.indexOf('=')
    if (i > 0) jar.set(part.slice(0, i), part.slice(i + 1))
  }
  const parts: string[] = []
  for (let n = 0; jar.has(`${key}.${n}`); n++) parts.push(jar.get(`${key}.${n}`)!)
  if (!parts.length) return null
  return decodeValue(parts.join(''))
}

/** Índices dos pedaços de `key` presentes no document.cookie. */
function chunkIndexes(cookieString: string, key: string): number[] {
  const prefix = `${key}.`
  return cookieString.split('; ').map((p) => p.slice(0, p.indexOf('='))).filter((n) => n.startsWith(prefix))
    .map((n) => Number(n.slice(prefix.length))).filter((n) => Number.isInteger(n) && n >= 0)
}

interface Storage { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

/**
 * Armazenamento do login em cookies do domínio comum. A sessão que já estava no localStorage deste subdomínio
 * (de antes da mudança) passa para o cookie na primeira leitura e sai do localStorage, para que "Sair" em qualquer
 * subdomínio valha em todos. Se o cookie não puder ser gravado, fica no localStorage como antes.
 */
export function sharedCookieStorage(domain: string): Storage {
  const attrs = `domain=.${domain}; path=/; SameSite=Lax; Secure`
  const write = (name: string, value: string, maxAge: number) => { document.cookie = `${name}=${value}; ${attrs}; max-age=${maxAge}` }
  const clear = (key: string, from = 0) => { for (const n of chunkIndexes(document.cookie, key)) if (n >= from) write(`${key}.${n}`, '', 0) }
  const local = {
    get: (key: string) => { try { return localStorage.getItem(key) } catch { return null } },
    set: (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* sem armazenamento */ } },
    remove: (key: string) => { try { localStorage.removeItem(key) } catch { /* sem armazenamento */ } },
  }
  const writeCookie = (key: string, value: string): boolean => {
    const chunks = splitChunks(encodeValue(value))
    chunks.forEach((c, n) => write(`${key}.${n}`, c, MAX_AGE))
    clear(key, chunks.length)
    if (readChunks(document.cookie, key) === value) return true
    clear(key)
    return false
  }
  return {
    getItem(key) {
      const shared = readChunks(document.cookie, key)
      if (shared !== null) return shared
      const old = local.get(key)
      if (old !== null && writeCookie(key, old)) local.remove(key)
      return old
    },
    setItem(key, value) {
      if (writeCookie(key, value)) local.remove(key)
      else local.set(key, value)
    },
    removeItem(key) {
      clear(key)
      local.remove(key)
    },
  }
}
