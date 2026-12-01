import {
  Award, Banknote, BarChart3, CircleDollarSign, Building2, CalendarDays, CalendarRange, ClipboardCheck, ClipboardList, Drum, FolderOpen, GraduationCap, History,
  Globe, HandCoins, Home, PieChart, Hourglass, Music2, Palette, ShieldCheck, Store, Table2, Tags, TrendingDown, TrendingUp, Truck, UserRound, UserRoundCheck, Users, Wallet, type LucideIcon,
} from 'lucide-react'
import { hasPermission, type GrantedPermission, type PermissionKey, type PermissionScope } from '@/core/permissions'

/** Áreas do menu: cada uma é UM item à esquerda; as subpáginas ficam dentro dela (página inicial com cartões). */
export type HubKey = 'oficina' | 'financeiro' | 'organizacao'
export const HUBS: Record<HubKey, {
  label: string; icon: LucideIcon; description: string
  /** Quem tem esta permissão vê a área mesmo sem subpáginas (a página inicial dela tem conteúdo próprio). */
  homePermission?: PermissionKey
  /** A área só existe para quem tem ao menos uma destas permissões (em toda a organização), além de ter alguma subpágina. */
  requiresAny?: PermissionKey[]
}> = {
  oficina: { label: 'Oficina', icon: GraduationCap, description: 'Alunos, presença, lista de espera e relatórios.' },
  financeiro: { label: 'Financeiro', icon: Banknote, description: 'Receitas, despesas, distribuição, pagamentos, valores, cobranças e bolsas.', homePermission: 'finance.read' },
  // Área de administração: quem só vê fornecedores ou pastas do Drive não a tem no menu (as páginas abrem por link).
  organizacao: { label: 'Organização', icon: Building2, description: 'Ciclos, fornecedores, categorias e Google Drive.', requiresAny: ['cycles.manage', 'structure.manage', 'suppliers.manage', 'drive.manage'] },
}
export const HUB_ORDER: HubKey[] = ['oficina', 'financeiro', 'organizacao']

export interface NavItem {
  to: string // relativo a /:orgSlug
  label: string
  icon: LucideIcon
  /** Nome no caminho de navegação (breadcrumb), quando diferente do menu. */
  crumb?: string
  /** Subpágina de uma área (Oficina, Financeiro, Organização). Sem `group`: item direto do menu. */
  group?: HubKey
  /** `true` nos itens do fim do menu (administração), separados por um traço. */
  admin?: boolean
  description?: string
  /** Se definido, o item só aparece para quem tem a permissão (a segurança real é o RLS). */
  permission?: PermissionKey
  /** Escopo mínimo para aparecer (padrão: próprio). */
  minScope?: PermissionScope
}

// Fonte única da navegação. A ordem aqui é a ordem no menu e nos cartões.
export const NAV_ITEMS: NavItem[] = [
  { to: '', label: 'Início', icon: Home },
  { to: 'perfil', label: 'Meu perfil', icon: UserRound },
  { to: 'naipes', label: 'Naipes', crumb: 'Naipes e instrumentos', icon: Drum },
  { to: 'membros', label: 'Integrantes', icon: Users, permission: 'members.read' },
  { to: 'formularios', label: 'Formulários', icon: ClipboardList, permission: 'forms.manage' },
  { to: 'repertorio', label: 'Repertório', icon: Music2, permission: 'repertoire.read' },
  { to: 'eventos', label: 'Calendário', icon: CalendarDays, permission: 'events.read' },

  { to: 'presenca', label: 'Presença', icon: ClipboardCheck, group: 'oficina', permission: 'attendance.record', description: 'Chamada dos ensaios e das aulas.' },
  { to: 'tabela-de-presenca', label: 'Tabela de presença', icon: Table2, group: 'oficina', permission: 'attendance.read', minScope: 'group', description: 'Alunos e datas das aulas já encerradas; correção e datas que contam.' },
  { to: 'alunos', label: 'Alunos', icon: GraduationCap, group: 'oficina', permission: 'members.read', minScope: 'group', description: 'Quem está na oficina como aluno.' },
  // Vagas fica dentro de Naipes e instrumentos (botão na página), não no menu nem na Oficina.
  { to: 'vagas', label: 'Vagas', icon: UserRoundCheck, permission: 'capacity.read' },
  { to: 'lista-de-espera', label: 'Lista de espera', icon: Hourglass, group: 'oficina', permission: 'member_cycles.read', minScope: 'group', description: 'Quem espera uma vaga e pode ser promovido.' },
  { to: 'relatorios', label: 'Relatórios de presença', icon: BarChart3, group: 'oficina', permission: 'attendance.read', minScope: 'group', description: 'Presença por pessoa, instrumento e mês.' },

  { to: 'receitas', label: 'Receitas', icon: TrendingUp, group: 'financeiro', permission: 'finance.read', description: 'Mensalidades e outras receitas, mês a mês.' },
  { to: 'despesas', label: 'Despesas', icon: TrendingDown, group: 'financeiro', permission: 'finance.read', description: 'Despesas e pagamentos da equipe, mês a mês.' },
  { to: 'distribuicao', label: 'Distribuição', icon: PieChart, group: 'financeiro', permission: 'finance.read', description: 'Como as mensalidades são divididas: hora-aula, % e grupos.' },
  { to: 'pagamentos', label: 'Pagamentos', icon: HandCoins, group: 'financeiro', permission: 'finance.read', description: 'Pagamentos da equipe, mês a mês.' },
  { to: 'valores', label: 'Valores', icon: CircleDollarSign, group: 'financeiro', permission: 'finance.read', description: 'Valor mensal de cada categoria, por ciclo.' },
  { to: 'cobrancas', label: 'Cobranças', icon: Wallet, group: 'financeiro', permission: 'billing.read', description: 'Cobranças do mês e pagamentos.' },
  { to: 'bolsas', label: 'Bolsas', icon: Award, group: 'financeiro', permission: 'scholarships.manage', description: 'Quem tem bolsa e quanto isso pesa.' },

  { to: 'ciclos', label: 'Ciclos', icon: CalendarRange, group: 'organizacao', permission: 'cycles.manage', description: 'Períodos do bloco (ex.: Carnaval 2026/27).' },
  { to: 'funcoes', label: 'Categorias', icon: Tags, group: 'organizacao', permission: 'structure.manage', description: 'Produção, Apoio e outras categorias; refletem em Valores.' },
  { to: 'fornecedores', label: 'Fornecedores', icon: Truck, group: 'organizacao', permission: 'suppliers.read', description: 'Contatos de som, tenda, banheiro e mais.' },
  { to: 'drive', label: 'Google Drive', icon: FolderOpen, group: 'organizacao', permission: 'drive.read', description: 'Pastas do Drive e quem pode vê-las.' },

  { to: 'site', label: 'Site', icon: Globe, admin: true, permission: 'settings.manage' },
  { to: 'gerenciar-loja', label: 'Loja', icon: Store, admin: true, permission: 'shop.manage', description: 'Produtos, estoque e pedidos da loja.' },
  { to: 'interface', label: 'Interface', icon: Palette, admin: true, permission: 'org.manage' },
  { to: 'acesso', label: 'Acesso e papéis', icon: ShieldCheck, admin: true, permission: 'roles.manage' },
  { to: 'auditoria', label: 'Auditoria e backups', icon: History, admin: true, permission: 'audit.read' },
]

/** O item do menu aparece para quem tem estas permissões? Sem permissão exigida, sim. */
export function navItemVisible(i: Pick<NavItem, 'permission' | 'minScope'>, granted: GrantedPermission[]): boolean {
  return !i.permission || hasPermission(granted, i.permission, i.minScope ?? 'own')
}

/** A área aparece? Precisa de alguma subpágina visível (ou da permissão da página inicial) e, se houver, de uma das permissões exigidas. */
export function hubVisible(hub: HubKey, granted: GrantedPermission[]): boolean {
  const h = HUBS[hub]
  if (h.requiresAny && !h.requiresAny.some((p) => hasPermission(granted, p))) return false
  const home = h.homePermission ? hasPermission(granted, h.homePermission, 'own') : false
  return home || NAV_ITEMS.some((i) => i.group === hub && navItemVisible(i, granted))
}

/** Subpáginas com permissão própria (a de configurações exige a de editar). Chave: primeiro segmento / segundo segmento. */
const SUB_ROUTE_PERMISSION: Record<string, { permission: PermissionKey; minScope?: PermissionScope }> = {
  'formularios/configuracoes': { permission: 'forms.manage' },
  'naipes/configuracoes': { permission: 'structure.manage' },
  'eventos/configuracoes': { permission: 'events.manage' },
}

/**
 * A pessoa pode abrir esta página? `rest` = caminho depois de /:slug. Mesma regra do menu (fonte única: NAV_ITEMS e HUBS).
 * Só decide a INTERFACE (quem digita a URL vê o aviso de sem acesso em vez de uma tela vazia); quem protege os dados é o banco.
 */
export function canOpenPath(rest: string, granted: GrantedPermission[]): boolean {
  const segs = rest.split('/').filter(Boolean)
  const first = segs[0] ?? ''
  if (first === '') return true
  if ((HUB_ORDER as string[]).includes(first)) return hubVisible(first as HubKey, granted)
  const sub = segs[1] ? SUB_ROUTE_PERMISSION[`${first}/${segs[1]}`] : undefined
  if (sub && !hasPermission(granted, sub.permission, sub.minScope ?? 'org')) return false
  const item = NAV_ITEMS.find((i) => i.to === first)
  return item ? navItemVisible(item, granted) : true
}

const SUB_LABEL: Record<string, string> = { configuracoes: 'Configurações', organograma: 'Organograma', nomes: 'Nomes de naipes', funcoes: 'Categorias', listas: 'Listas do cadastro', modelos: 'Seções modelo', envio: 'Textos padrão' }

/** De onde o usuário saiu: guardado no estado da navegação para o "Voltar". */
export interface CameFrom { path: string; label: string }

/** Nome da página para o "Voltar para …" (o último item do caminho de navegação; "Início" na raiz). */
export function pageLabel(pathname: string, base: string): string {
  const segs = pathname.slice(base.length).split('/').filter(Boolean)
  const c = crumbsFor(segs, base)
  return c.length ? c[c.length - 1].label : 'Início'
}

/** Caminho de navegação (breadcrumb) a partir das partes da URL depois do slug. O último item é a página atual (sem link). */
export function crumbsFor(segs: string[], base: string): { label: string; to?: string; solo?: boolean }[] {
  if (segs.length === 0) return []
  const first = segs[0]
  const hubKey = (HUB_ORDER as string[]).includes(first) ? (first as HubKey) : undefined
  const item = NAV_ITEMS.find((i) => i.to === first)
  const out: { label: string; to?: string; solo?: boolean }[] = []
  if (first === 'vagas') {
    // Vagas fica dentro de Naipes e instrumentos.
    out.push({ label: 'Naipes e instrumentos', to: `${base}/naipes` }, { label: 'Vagas' })
    return out
  }
  if (hubKey) {
    out.push({ label: HUBS[hubKey].label, to: segs.length > 1 ? `${base}/${hubKey}` : undefined })
  } else if (item) {
    if (item.group) out.push({ label: HUBS[item.group].label, to: `${base}/${item.group}` })
    // "Presença" dentro de uma chamada volta para a lista do dia (sem ?lista, a página abriria de novo na chamada do naipe).
    out.push({ label: item.crumb ?? item.label, to: segs.length > 1 ? `${base}/${first}${first === 'presenca' ? '?lista=1' : ''}` : undefined })
  }
  if (segs.length > 1 && !hubKey) {
    let path = `${base}/${first}`
    segs.slice(1).forEach((seg, i, rest) => {
      path += `/${seg}`
      const last = i === rest.length - 1
      out.push({ label: SUB_LABEL[seg] ?? (first === 'presenca' ? 'Chamada' : 'Detalhe'), to: last ? undefined : path })
    })
  }
  return out
}
