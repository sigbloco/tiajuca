import { RichText } from '@/components/shared/RichText'
import { useQuery } from '@tanstack/react-query'
import { Globe, LogOut, Store } from 'lucide-react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/primitives'
import { useAuth } from '@/core/auth'
import { friendlyError } from '@/core/errors'
import { shopUrl, siteHome, siteUrl } from '@/core/hosts'
import { DEFAULT_ORG_SLUG, supabase } from '@/core/supabase'
import { AuthLayout } from './AuthLayout'

/** Única forma de entrar: conta Google. Quem chega ao bloco vem pelos formulários de inscrição, não por cadastro aberto. */
export function GoogleButton({ next }: { next?: string }) {
  const { signInWithGoogle } = useAuth()
  return (
    <Button type="button" variant="outline" className="w-full" onClick={() => signInWithGoogle(next).catch((e) => toast.error(friendlyError(e)))}>
      Continuar com Google
    </Button>
  )
}

/**
 * Quem entra com o Google e ainda não tem cadastro ligado (ou é só integrante) vê sempre a tela "em construção":
 * a área dos integrantes ainda não está pronta. Dá para ir à loja ou ao site.
 */
export function NoOrganizationPage() {
  const { signOut, session } = useAuth()
  // Quem se inscreveu por um formulário com login vê só o andamento da inscrição (nenhum acesso antes de a direção avaliar).
  const status = useQuery({
    queryKey: ['my-submission-info', session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => { const { data, error } = await supabase.rpc('my_submission_info'); if (error) throw error; return data as { status: string; message: string | null } },
  })
  if (status.data?.status === 'pending') {
    return (
      <AuthLayout title="Inscrição em avaliação" subtitle={<RichText text={status.data.message ?? 'Recebemos a sua inscrição e a direção está avaliando. Você receberá a confirmação por e-mail.'} />}>
        <Button variant="ghost" className="w-full" onClick={() => signOut()}><LogOut className="h-4 w-4" /> Sair</Button>
      </AuthLayout>
    )
  }
  return (
    <AuthLayout title="Área em construção" subtitle="A área dos integrantes ainda está sendo construída. Em breve estará disponível por aqui.">
      <div className="space-y-2">
        <Button asChild className="w-full"><Link to={shopUrl(DEFAULT_ORG_SLUG)}><Store className="h-4 w-4" /> Ir para a loja</Link></Button>
        <Button asChild variant="outline" className="w-full"><Link to={siteHome()}><Globe className="h-4 w-4" /> Ver o site</Link></Button>
        <Button variant="ghost" className="w-full" onClick={() => signOut()}><LogOut className="h-4 w-4" /> Sair</Button>
      </div>
    </AuthLayout>
  )
}

/** Login da área dos integrantes, no subdomínio dela (a sessão vale só neste endereço). Entrando, volta para a página pedida. */
export function MembersLoginPage() {
  const { session, loading } = useAuth()
  const [params] = useSearchParams()
  const v = params.get('voltar')
  const back = v && v.startsWith('/') && !v.startsWith('//') ? v : '/'
  if (!loading && session) return <Navigate to={back} replace />
  return (
    <AuthLayout title="Área dos integrantes" subtitle="Entre com a conta Google do seu cadastro no bloco.">
      <GoogleButton next={back} />
      <p className="mt-3 text-center text-xs text-muted-foreground">Veja a <Link to={siteUrl('/privacidade')} className="font-semibold hover:underline">política de privacidade</Link>.</p>
    </AuthLayout>
  )
}
