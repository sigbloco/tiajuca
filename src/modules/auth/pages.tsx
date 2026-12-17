import { RichText } from '@/components/shared/RichText'
import { useQuery } from '@tanstack/react-query'
import { Globe, LogOut, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/primitives'
import { useAuth } from '@/core/auth'
import { shopUrl, siteHome } from '@/core/hosts'
import { DEFAULT_ORG_SLUG, supabase } from '@/core/supabase'
import { AuthLayout } from './AuthLayout'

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

