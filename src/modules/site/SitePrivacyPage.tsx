import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Card, Skeleton } from '@/components/ui/primitives'
import { siteHome } from '@/core/hosts'
import { DEFAULT_ORG_SLUG } from '@/core/supabase'
import { useAreaTheme } from '@/core/useAreaTheme'
import { usePublicSite } from './LandingPage'
import { buildSitePrivacyNotice } from './privacy'

/** Política de privacidade do site e da área dos integrantes (pública; o Google pede o link dela para o login). */
export function SitePrivacyPage() {
  const { data, isLoading } = usePublicSite(DEFAULT_ORG_SLUG)
  useAreaTheme(data?.org.theme, 'site', data?.org)
  const name = data?.org.name ?? ''
  useEffect(() => { if (name) document.title = `Política de privacidade · ${name}` }, [name])
  const email = data?.site.links?.find((l) => l.kind === 'email' && l.value)?.value ?? null
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-8">
      <Link to={siteHome()} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary hover:underline"><ArrowLeft className="h-5 w-5" aria-hidden /> Voltar para o site</Link>
      <h1>Política de privacidade</h1>
      {isLoading || !data
        ? <Skeleton className="h-64" />
        : buildSitePrivacyNotice(name, email).map((s) => (
          <Card key={s.title} className="space-y-2 p-5">
            <h2 className="text-lg font-bold">{s.title}</h2>
            {s.paragraphs.map((p) => <p key={p} className="text-sm">{p}</p>)}
          </Card>
        ))}
    </main>
  )
}
