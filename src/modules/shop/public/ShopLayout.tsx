import { plural } from '@/core/format'
import { useQuery } from '@tanstack/react-query'
import { LogIn, LogOut, ShoppingCart } from 'lucide-react'
import { useEffect } from 'react'
import { Link, Outlet, useLocation, useParams } from 'react-router-dom'
import { OrgLogo } from '@/components/shared/OrgLogo'
import { LoadingPage } from '@/components/shared/LoadingScreen'
import { Button, Card } from '@/components/ui/primitives'
import { useAuth } from '@/core/auth'
import { DEFAULT_ORG_SLUG } from '@/core/supabase'
import { useAreaTheme } from '@/core/useAreaTheme'
import { applyBrandToDocument } from '@/modules/auth/AuthLayout'
import { useShopLabel } from '@/modules/site/useShopLabel'
import { BackButton } from '@/components/shared/BackButton'
import { LoginDialog } from './LoginDialog'
import { StoreProvider, fetchStore, useStore } from './StoreContext'
import { homeOf, shopBase, siteHome } from '@/core/hosts'

/** Aviso de preço de integrante, logo abaixo do "Voltar": quem entrou vê que o preço dele está valendo; quem não entrou, o convite. */
function MemberNotice() {
  const { store, isMember, isSpecial, setLoginOpen } = useStore()
  const { session } = useAuth()
  const { pathname } = useLocation()
  const hasDiscount = store.products.some((p) => p.member_discount_pct > 0 || !!p.special_price_cents)
  if (isMember) return <p role="status" className="mb-4 inline-block rounded-full bg-secondary px-3 py-1 text-sm font-bold text-secondary-foreground">{isSpecial ? 'Preço especial ativo' : 'Preço de integrante ativo'}</p>
  // No carrinho e na finalização o convite tem o seu próprio cartão.
  if (session || /\/(carrinho|finalizar)\/?$/.test(pathname)) return null
  return (
    <div className="mb-4 space-y-2">
      <Button className="w-full" onClick={() => setLoginOpen(true)}><LogIn className="h-4 w-4" aria-hidden /> Entrar com o Google</Button>
      <Card className="border-secondary p-3 text-sm">{hasDiscount ? 'Entre com o Google para acompanhar seus pedidos. Integrantes têm preços especiais.' : 'Entre com o Google para preencher seus dados e acompanhar seus pedidos sem precisar de código.'}</Card>
    </div>
  )
}

function Header() {
  const { store, cart, basePath } = useStore()
  const { session, signOut } = useAuth()
  const shopLabel = useShopLabel(store.org.slug)
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-header text-header-foreground">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link to={homeOf(basePath)} className="flex min-w-0 flex-1 items-center gap-2">
          <OrgLogo name={store.org.name} logoPath={store.org.logo_path} className="h-10 w-10 shrink-0" />
          <span className="min-w-0 font-display text-lg font-extrabold leading-[1.05]" aria-label={shopLabel}>
            {/* Celular: primeira palavra numa linha e o resto na de baixo ("Boutique" / "da Tia"). */}
            <span className="block sm:inline" aria-hidden>{shopLabel.split(' ')[0]}</span>
            {shopLabel.includes(' ') && <span className="block sm:ml-1 sm:inline" aria-hidden>{shopLabel.slice(shopLabel.indexOf(' ') + 1)}</span>}
          </span>
        </Link>
        <nav className="flex shrink-0 items-center gap-3 text-sm">
          <Link to={`${basePath}/consultar`} className="font-semibold text-primary hover:underline">Pedidos</Link>
          <Link to={`${basePath}/carrinho`} className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border px-3 hover:bg-muted" aria-label={`Carrinho, ${plural(cart.itemCount, 'item', 'itens')}`}>
            <ShoppingCart className="h-5 w-5" />
            {cart.itemCount > 0 && <span className="ml-1 font-bold">{cart.itemCount}</span>}
          </Link>
          {session && (
            <button type="button" aria-label="Sair" title="Sair" onClick={() => void signOut()} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-border px-3 font-semibold hover:bg-muted">
              <LogOut className="h-5 w-5" /><span className="hidden sm:inline">Sair</span>
            </button>
          )}
        </nav>
      </div>
    </header>
  )
}

function Shell() {
  const { store, notices, dismissNotices, basePath } = useStore()
  const shopLabel = useShopLabel(store.org.slug)
  const { pathname } = useLocation()
  // Cores: as gerais do bloco + as da loja (Interface → Loja). Ao sair da loja, voltam as gerais.
  useAreaTheme(store.org.theme, 'shop', store.org)
  useEffect(() => {
    applyBrandToDocument({ name: shopLabel, logo_path: store.org.logo_path })
  }, [store, shopLabel])
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <LoginDialog />
      <main className="mx-auto max-w-5xl px-4 pb-6 pt-3">
        {pathname.replace(/\/$/, '') === basePath ? <BackButton to={siteHome()} name="o site" /> : <BackButton to={homeOf(basePath)} name={shopLabel} />}
        {/* Na página de privacidade o aviso de preço não faz sentido. */}
        {!pathname.replace(/\/$/, '').endsWith('/privacidade') && <MemberNotice />}
        {notices.length > 0 && (
          <Card role="status" className="mb-4 border-secondary p-3 text-sm">
            <ul className="list-disc space-y-1 pl-5">{notices.map((n) => <li key={n}>{n}</li>)}</ul>
            <button type="button" className="mt-2 font-semibold text-primary hover:underline" onClick={dismissNotices}>Entendi</button>
          </Card>
        )}
        <Outlet />
      </main>
      <footer className="mx-auto max-w-5xl px-4 pb-8 text-center text-sm text-muted-foreground">
        <Link className="hover:underline" to={`${basePath}/privacidade`}>Aviso de privacidade</Link>
      </footer>
    </div>
  )
}

/** Moldura pública da loja: carrega vitrine + tema do bloco e provê o carrinho. Não exige login. */
export function ShopLayout() {
  const { orgSlug = DEFAULT_ORG_SLUG } = useParams() // no subdomínio da loja o endereço não traz o slug
  const q = useQuery({ queryKey: ['shop', 'store', orgSlug], queryFn: () => fetchStore(orgSlug), staleTime: 15_000 })
  if (q.isLoading) return <LoadingPage /> // a mesma tela de carregando da abertura (sem piscar para esqueletos cinza)
  if (q.isError) return <main className="mx-auto max-w-xl p-6"><Card className="p-6">Não foi possível carregar a loja agora. Tente novamente em instantes.</Card></main>
  if (!q.data) return <main className="mx-auto max-w-xl p-6"><Card className="p-6">Loja não encontrada.</Card></main>
  return (
    <StoreProvider store={q.data} basePath={shopBase(orgSlug)}>
      <Shell />
    </StoreProvider>
  )
}
