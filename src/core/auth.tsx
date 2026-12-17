import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { HOSTS, currentArea, setMembersHint } from './hosts'
import { supabase } from './supabase'

interface AuthContextValue {
  session: Session | null
  loading: boolean
  /** `next`: caminho interno para voltar depois do login com Google (ex.: a loja). */
  signInWithGoogle: (next?: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const origin = () => window.location.origin

const POST_LOGIN_KEY = 'sigbloco:post-login'
/** Caminho interno guardado antes do login com Google (uso único). Só aceita caminhos do próprio site. */
export function takePostLoginPath(): string | null {
  try {
    const v = sessionStorage.getItem(POST_LOGIN_KEY)
    sessionStorage.removeItem(POST_LOGIN_KEY)
    return v && v.startsWith('/') && !v.startsWith('//') ? v : null
  } catch { return null }
}

let signingOut = false
/** true logo depois de o usuário clicar em Sair: as áreas protegidas voltam à página inicial (sem abrir o login). */
export const isSigningOut = () => signingOut

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) signingOut = false
      // Na área dos integrantes, avisa o site (outro subdomínio) se há login, para o botão levar direto ou abrir a janela.
      // Saiu em qualquer subdomínio (o login é um só para todos): o aviso também sai.
      if (currentArea() === 'members') setMembersHint(!!s)
      else if (event === 'SIGNED_OUT') setMembersHint(false)
      setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      loading,
      async signInWithGoogle(next) {
        // Nos subdomínios (loja, integrantes) o Google volta direto para a página pedida: a raiz de cada um é outra página.
        // A janela do site manda a pessoa para a área dos integrantes (URL completa, só desse endereço): a sessão nasce lá.
        // No endereço único, volta para "/" e o RootRedirect leva ao caminho guardado.
        const toMembers = !!HOSTS && !!next && next.startsWith(`https://${HOSTS.members}/`)
        const direct = currentArea() !== 'legacy' && !!next && next.startsWith('/') && !next.startsWith('//')
        if (next && !direct && !toMembers) try { sessionStorage.setItem(POST_LOGIN_KEY, next) } catch { /* sem armazenamento: volta para o início */ }
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: toMembers ? next : `${origin()}${direct ? next : '/'}` },
        })
        if (error) throw error
      },
      async signOut() {
        signingOut = true
        const { error } = await supabase.auth.signOut()
        if (error) { signingOut = false; throw error }
      },
    }),
    [session, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
