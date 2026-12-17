import { useQuery } from '@tanstack/react-query'
import { Cake, ChevronRight, Star, UserRound } from 'lucide-react'
import { HighlightCards, isSpecial } from '@/modules/events/Highlights'
import { FitBox, FitLabel, FitText } from '@/components/shared/FitText'
import { useParticipationLine } from '@/modules/profile/participationLine'
import { useProfileGaps } from '@/modules/profile/profileGaps'
import { useState } from 'react'
import { useCycles } from '@/modules/cycles/service'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, Sheet, Skeleton, cn } from '@/components/ui/primitives'
import { addDaysIso, formatCurrency, formatDate, formatDayShort, plural, pluralWord, todayIso } from '@/core/format'
import { useOrganization } from '@/core/organization'
import { usePermission } from '@/core/permissions'
import { supabase } from '@/core/supabase'
import { MemberLink } from '@/modules/members/MemberLink'
import { EventCard } from '@/modules/events/EventCard'
import { EventSheet } from '@/modules/events/EventSheet'
import { MergedEventCard } from '@/modules/events/MergedEventCard'
import { groupSimultaneous } from '@/modules/events/grouping'
import { audienceSectionIds, getAudiencesFor, listActivities, type Activity } from '@/modules/events/service'
import { orgBase } from '@/core/hosts'

const ROLE_LABEL: Record<string, string> = { titular: 'Titular do bloco', direcao: 'Direção', professor: 'Professor/Monitor', integrante: 'Integrante' }

function Stat({ label, labelShort, value, hint, tone, compact, size, onSize }: { /** Fonte única do valor, escolhida pela linha de caixas (a menor que cabe em todas). */ size?: number; onSize?: (n: number) => void; label: string; /** Forma curta do título, usada só se o completo não couber (compact). */ labelShort?: string; value: string | number; hint?: string; tone?: string; /** Caixas lado a lado numa linha só: fontes menores que se ajustam à largura. */ compact?: boolean }) {
  if (compact) {
    // Título (mesmo tamanho em todas), valor (mesma fonte em todas, a menor que cabe) e linha pequena: o valor fica colado no título, alinhado pelo topo.
    return (
      <Card className="flex h-full min-w-0 flex-1 flex-col p-1.5">
        <FitLabel full={label} short={labelShort ?? label} minFull={11} className="text-[11px] leading-none text-muted-foreground" />
        <div className="relative h-6 shrink-0">
          <FitBox min={9} max={26} align="start" forceSize={size} onFit={onSize} className={cn('px-1 font-display font-bold text-foreground', tone)}>{value}</FitBox>
        </div>
        <div className="h-3.5 -mt-0.5"><FitText min={8} className="text-[10px] leading-snug text-muted-foreground">{hint ?? ' '}</FitText></div>
      </Card>
    )
  }
  return (
    <Card className="h-full p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('font-display text-xl font-bold', tone)}>{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </Card>
  )
}

const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/s$/, '')

/** Naipes da pessoa no ciclo (equipe ou aluno/participante): usados para esconder a oficina dos outros naipes. */
function useMySections(orgId: string, memberId: string, cycleId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['my-sections', orgId, memberId, cycleId],
    enabled: enabled && Boolean(cycleId),
    queryFn: async () => {
      const [secs, inst, staff, parts] = await Promise.all([
        supabase.from('sections').select('id, name').eq('organization_id', orgId).eq('is_active', true),
        supabase.from('instruments').select('id, section_id').eq('organization_id', orgId).limit(1000),
        supabase.from('staff_assignments').select('section_id, instrument_id').eq('organization_id', orgId).eq('member_id', memberId).eq('cycle_id', cycleId!).is('valid_to', null).in('staff_kind', ['professor', 'monitor']),
        supabase.from('cycle_participations').select('instrument_id').eq('member_id', memberId).eq('cycle_id', cycleId!).not('instrument_id', 'is', null),
      ])
      const insMap = new Map((inst.data ?? []).map((x) => [x.id as string, x.section_id as string]))
      const ids = new Set<string>()
      for (const r of staff.data ?? []) {
        const sid = r.section_id ?? (r.instrument_id ? insMap.get(r.instrument_id) : undefined)
        if (sid) ids.add(sid as string)
      }
      for (const r of parts.data ?? []) { const sid = insMap.get(r.instrument_id as string); if (sid) ids.add(sid) }
      const all = (secs.data ?? []).map((x) => ({ id: x.id as string, plain: plain(x.name as string) }))
      return { mine: new Set(all.filter((x) => ids.has(x.id)).map((x) => x.plain)), all: all.map((x) => x.plain), sectionPlain: new Map(all.map((x) => [x.id, x.plain] as const)), instSection: insMap }
    },
  })
}

/** Aniversariantes do dia: visível a todos (só nome). */
function BirthdaysToday({ orgId, tz }: { orgId: string; tz: string }) {
  const today = todayIso(tz)
  const { data } = useQuery({
    queryKey: ['birthdays-today', orgId, today],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('todays_birthdays', { p_org: orgId, p_date: today })
      if (error) throw error
      return (data ?? []) as { member_id: string; name: string }[]
    },
  })
  if (!data || data.length === 0) return null
  return (
    // Rótulo e nomes na mesma linha; os nomes descem só se não couberem.
    <Card className="flex flex-wrap items-center gap-x-2 gap-y-1 p-3">
      <p className="flex items-center gap-2 font-semibold"><Cake className="h-4 w-4 text-foreground" strokeWidth={2.75} /> {pluralWord(data.length, 'Aniversariante', 'Aniversariantes')} do dia:</p>
      <p className="text-muted-foreground">
        {data.map((p, i) => <span key={p.member_id}>{i > 0 && ', '}<MemberLink id={p.member_id} className="font-semibold text-foreground">{p.name}</MemberLink></span>)}
      </p>
    </Card>
  )
}

function UpcomingEvents({ orgId, memberId, slug, tz, filterByMine }: { orgId: string; memberId: string; slug: string; tz: string; filterByMine: boolean }) {
  const today = todayIso(tz)
  const allCycles = useCycles()
  const cycleId = (allCycles.data ?? []).find((c) => c.is_current)?.id
  const [shown, setShown] = useState(3)
  const [sheet, setSheet] = useState<{ activity: Activity; edit?: boolean } | null>(null)
  const my = useMySections(orgId, memberId, cycleId, filterByMine)
  // Busca até o fim do ciclo atual (para os destaques); a lista de baixo continua nos próximos 90 dias.
  const cycleEnd = (allCycles.data ?? []).find((c) => c.is_current)?.ends_on
  const horizon = addDaysIso(today, 90)
  const to = cycleEnd && cycleEnd > horizon ? cycleEnd : horizon
  const { data, isLoading } = useQuery({
    queryKey: ['activities', orgId, 'upcoming', today, to],
    queryFn: async () => (await listActivities({ orgId, from: today, to })).filter((a) => a.status !== 'cancelled'),
  })
  // Evento com PÚBLICO definido segue o público (naipe ou instrumento); sem público, aparece para todos.
  const audiences = useQuery({ queryKey: ['audiences-upcoming', (data ?? []).map((a) => a.id).join(',')], enabled: (data?.length ?? 0) > 0, queryFn: () => getAudiencesFor((data ?? []).map((a) => a.id)) })
  // Oficina de outro naipe não aparece (vale para professor, monitor e aluno). 
  const visible = (data ?? []).filter((a) => {
    if (!filterByMine || !my.data || my.data.mine.size === 0) return true
    const aud = audiences.data?.get(a.id)
    if (aud && aud.length > 0) {
      const sids = audienceSectionIds(aud, my.data.instSection)
      if (sids.size === 0) return true // público só de categoria: aparece para todos
      return [...sids].some((sid) => my.data!.mine.has(my.data!.sectionPlain.get(sid) ?? ''))
    }
    return true
  })
  // Eventos pontuais (sem recorrência) do ciclo vão para o bloco "Em destaque"; o resto segue por dia.
  const specials = visible.filter((a) => isSpecial(a) && (!a.cycle_id || a.cycle_id === cycleId)).slice(0, 12)
  const specialIds = new Set(specials.map((a) => a.id))
  const regular = visible.filter((a) => !specialIds.has(a.id) && a.activity_date <= horizon)
  const todayCount = regular.filter((a) => a.activity_date === today).length
  const list = regular.slice(0, todayCount + shown)
  const days = [...new Set(list.map((a) => a.activity_date))]
  const dayOf = (day: string) => (
    <section key={day} className="space-y-2">
      <h4>{day === today ? 'HOJE · ' : ''}{formatDayShort(day).toUpperCase()}</h4>
      {/* Eventos no mesmo horário viram um cartão só. */}
      {groupSimultaneous(list.filter((a) => a.activity_date === day)).map((g, i) => g.items.length > 1
        ? <MergedEventCard key={g.key} items={g.items} index={i} onOpen={(a) => setSheet({ activity: a })} />
        : <EventCard key={g.key} a={g.items[0]} index={i} onOpen={() => setSheet({ activity: g.items[0] })} onEdit={() => setSheet({ activity: g.items[0], edit: true })} />)}
    </section>
  )
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3"><h3>Próximos eventos</h3><Link className="text-primary hover:underline" to={`${orgBase(slug)}/eventos`}>Ver agenda</Link></div>
      {(isLoading || (filterByMine && my.isLoading)) && <Skeleton className="h-16" />}
      {data && visible.length === 0 && <p className="text-muted-foreground">Nenhum evento agendado.</p>}
      {/* Ordem: o que acontece hoje (a aula, por exemplo), depois os destaques, depois os próximos dias. */}
      {days.filter((d) => d === today).map(dayOf)}
      {specials.length > 0 && (
        <section className="space-y-2">
          <h4 className="flex items-center gap-1.5"><Star className="h-4 w-4 fill-current text-primary" aria-hidden /> Em destaque</h4>
          <HighlightCards items={specials} today={today} onPick={(a) => setSheet({ activity: a })} />
        </section>
      )}
      {days.filter((d) => d !== today).map(dayOf)}
      {regular.length > list.length && <Button variant="outline" className="w-full" onClick={() => setShown((n) => n + 3)}>Carregar mais...</Button>}
      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet && <EventSheet key={sheet.activity.id} startEditing={sheet.edit} activity={sheet.activity} defaultDate={today} onClose={() => setSheet(null)} />}
      </Sheet>
    </div>
  )
}

/**
 * Situação pessoal no ciclo ATUAL (o Início mostra sempre "agora"): status, frequência e mensalidade — ou pagamento, para quem é remunerado.
 * Quem é da direção/titular e não tem registro no ciclo não vê nada disso.
 */
function MyStatus({ orgId, memberId, slug, staff, direction }: { orgId: string; memberId: string; slug: string; staff: boolean; direction: boolean }) {
  const cycles = useCycles()
  // Cada caixa informa a maior fonte que cabe no valor dela; todas usam a menor delas (mesmo tamanho, bases alinhadas).
  const [fits, setFits] = useState<Record<string, number>>({})
  const valueSize = Object.values(fits).length > 0 ? Math.min(...Object.values(fits)) : undefined
  const fit = (id: string) => (n: number) => setFits((cur) => (cur[id] === n ? cur : { ...cur, [id]: n }))
  const sel = (cycles.data ?? []).find((c) => c.is_current) ?? (cycles.data ?? []).find((c) => c.is_active)
  const { data } = useQuery({
    queryKey: ['my-status', orgId, memberId, sel?.id],
    enabled: Boolean(sel),
    queryFn: async () => {
      const cycle = sel ? { id: sel.id, name: sel.name } : null
      const mc = cycle ? (await supabase.from('member_cycles').select('member_cycle_statuses(name)').eq('member_id', memberId).eq('cycle_id', cycle.id).maybeSingle()).data as { member_cycle_statuses: { name: string } | null } | null : null
      const att = cycle ? (await supabase.from('v_attendance_member_cycle').select('pct_present, records').eq('member_id', memberId).eq('cycle_id', cycle.id).maybeSingle()).data : null
      const pend = ((await supabase.from('monthly_charges').select('competence, final_amount, status, due_on').eq('member_id', memberId).in('status', ['pending']).order('competence')).data ?? []) as { final_amount: number; due_on: string }[]
      // Várias em aberto: soma o total e mostra a quantidade e a mais antiga.
      const charge = pend.length > 0 ? { final_amount: pend.reduce((t, c) => t + Number(c.final_amount), 0), due_on: pend[0].due_on, count: pend.length } : null
      const sch = cycle ? (await supabase.from('cycle_scholarships').select('percent').eq('member_id', memberId).eq('cycle_id', cycle.id).maybeSingle()).data as { percent: number } | null : null
      // Categorias do ciclo: remunerada (recebe) ou isenta (não paga mensalidade), com o Isento escolhido para o ciclo.
      const parts = cycle ? ((await supabase.from('cycle_participations').select('function_id, artistic_functions(kind, is_exempt, exempt_locked)').eq('member_id', memberId).eq('cycle_id', cycle.id).not('function_id', 'is', null)).data ?? []) as unknown as { function_id: string; artistic_functions: { kind: string | null; is_exempt: boolean; exempt_locked: boolean } | null }[] : []
      const ce = cycle ? Object.fromEntries(((await supabase.from('fee_cycle_exempt').select('function_id, is_exempt').eq('cycle_id', cycle.id)).data ?? []).map((r) => [r.function_id as string, !!r.is_exempt])) : {}
      const fnExempt = parts.some((p) => !!p.artistic_functions && (p.artistic_functions.exempt_locked || (p.function_id in ce ? ce[p.function_id] : p.artistic_functions.is_exempt)))
      const paidRole = parts.some((p) => p.artistic_functions?.kind === 'paid')
      const pay = (await supabase.from('staff_payments').select('amount, due_on').eq('member_id', memberId).eq('status', 'pending').order('due_on').limit(1).maybeSingle()).data as { amount: number; due_on: string } | null
      return { cycle, status: mc?.member_cycle_statuses?.name ?? null, att, charge, pay, paidRole, exempt: Number(sch?.percent ?? 0) >= 100 || fnExempt }
    },
  })
  if (!data) return <Skeleton className="h-24" />
  // Direção/titular sem registro no ciclo: nada disto se aplica (a visão da direção, mais abaixo, já mostra o ciclo).
  if (direction && !data.status && !data.paidRole) return null
  const receives = data.paidRole || direction || staff
  return (
    // Uma linha só, ocupando toda a largura: caixas iguais, com fonte que encolhe conforme a tela.
    <div className="grid grid-flow-col auto-cols-fr items-stretch gap-1.5">
      <Stat compact size={valueSize} onSize={fit('ciclo')} label="Ciclo" value={data.cycle?.name ?? '—'} />
      <Stat compact size={valueSize} onSize={fit('status')} label="Status" value={data.status ?? 'Sem registro'} />
      {!staff && !direction && <Stat compact size={valueSize} onSize={fit('freq')} label="Frequência" labelShort="Freq." value={data.att ? `${Number(data.att.pct_present).toLocaleString('pt-BR')}%` : '—'} hint={data.att ? `${data.att.records} registros` : 'sem chamadas ainda'} />}
      {/* Quem recebe (equipe, direção): o próximo pagamento a receber, com atalho para "Pagamentos que recebo" em Meu perfil. */}
      <Link to={receives ? `${orgBase(slug)}/perfil` : `${orgBase(slug)}/cobrancas`} className="flex min-w-0">
        {receives ? (
          <Stat compact size={valueSize} onSize={fit('valor')} label="A receber" labelShort="Receber" value={data.pay ? formatCurrency(Number(data.pay.amount)) : 'Nada pendente'} hint={data.pay ? `${data.pay.due_on < todayIso() ? "venceu" : "vence"} ${formatDate(data.pay.due_on)}` : undefined} />
        ) : (
          <Stat compact size={valueSize} onSize={fit('valor')} label="Mensalidade" labelShort="Mensal." value={data.exempt ? 'Isento' : data.charge ? formatCurrency(Number(data.charge.final_amount)) : 'Em dia'}
            hint={!data.exempt && data.charge ? (data.charge.count > 1 ? `${data.charge.count} em aberto · desde ${formatDate(data.charge.due_on)}` : `${data.charge.due_on < todayIso() ? "venceu" : "vence"} ${formatDate(data.charge.due_on)}`) : undefined} tone={!data.exempt && data.charge && data.charge.due_on < todayIso() ? 'text-destructive' : undefined} />
        )}
      </Link>
    </div>
  )
}

interface DirectionData {
  cycle: { name: string } | null
  members_total: number; members_active: number; members_inactive: number; members_waitlist: number
  /** Ativos no ciclo pelo Tipo da categoria de contribuição (sem Tipo: o nome da categoria). */
  by_type: { name: string; count: number }[]
  by_section: { name: string; active: number }[]
  capacity: { limited: number; full: number; capacity: number; occupied: number }
  billing: { previsto: number; recebido: number; pendente: number; inadimplentes: number; bolsas: number }
  scholarships: { bolsistas: number; equivalente: number }
  finance: { despesas: number; receitas: number; saldo: number }
}

/** Direção: visão completa. Nenhum dado pessoal sensível (LGPD) entra aqui. */
function DirectionDashboard({ orgId }: { orgId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['dash-direction', orgId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('dashboard_direction', { p_org: orgId })
      if (error) throw error
      return data as DirectionData
    },
  })
  if (isLoading || !data) return <Skeleton className="h-40" />
  const maxSection = Math.max(1, ...data.by_section.map((s) => s.active))
  return (
    <div className="space-y-3">
      <h2>Visão da direção {data.cycle && <span className="text-base font-normal text-muted-foreground">· {data.cycle.name}</span>}</h2>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Integrantes" value={data.members_total} />
        <Stat label="Ativos no ciclo" value={data.members_active} tone="text-success" />
        <Stat label="Inativos" value={data.members_inactive} />
        <Stat label="Lista de espera" value={data.members_waitlist} />
      </div>
      <Card className="space-y-2 p-4">
        <h3>Perfil do bloco</h3>
        <div className="flex flex-wrap gap-2">{(data.by_type ?? []).map((c) => <Badge key={c.name}>{c.name}: {c.count}</Badge>)}</div>
        <p className="pt-1 text-xs font-semibold uppercase text-muted-foreground">Ativos por naipe</p>
        {data.by_section.map((s) => (
          <div key={s.name} className="space-y-0.5">
            <div className="flex justify-between"><span>{s.name}</span><strong>{s.active}</strong></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${(s.active / maxSection) * 100}%` }} /></div>
          </div>
        ))}
        <p className="pt-1 text-muted-foreground">Vagas: {data.capacity.occupied}/{data.capacity.capacity} {pluralWord(data.capacity.occupied, 'ocupada', 'ocupadas')} em {plural(data.capacity.limited, 'instrumento', 'instrumentos')} com limite · <strong>{plural(data.capacity.full, 'lotado', 'lotados')}</strong></p>
      </Card>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Arrecadado no mês" value={formatCurrency(Number(data.billing.recebido))} hint={`previsto ${formatCurrency(Number(data.billing.previsto))}`} tone="text-success" />
        <Stat label="Pendente" value={formatCurrency(Number(data.billing.pendente))} hint={plural(data.billing.inadimplentes, 'inadimplente', 'inadimplentes')} tone={data.billing.inadimplentes ? 'text-destructive' : undefined} />
        <Stat label="Bolsas" value={plural(data.scholarships.bolsistas, 'pessoa', 'pessoas')} hint={`≈ ${plural(Number(data.scholarships.equivalente), 'bolsa integral', 'bolsas integrais')}`} />
        <Stat label="Saldo do mês" value={formatCurrency(Number(data.finance.saldo))} hint={`despesas ${formatCurrency(Number(data.finance.despesas))}`} tone={Number(data.finance.saldo) < 0 ? 'text-destructive' : 'text-success'} />
      </div>
    </div>
  )
}

export function HomePage() {
  const { membership } = useOrganization()
  const isDirection = usePermission('finance.read')
  const isStaff = usePermission('attendance.read', 'group')
  const line = useParticipationLine(membership?.organization_id ?? '', membership?.member_id, membership?.short_name ?? '')
  const gaps = useProfileGaps(membership?.organization_id, membership?.member_id, !!membership && !membership.roles.includes('titular'))
  if (!membership) return null
  return (
    <div className="space-y-4">
      <div>
        <h1>Olá, {membership.display_name.trim().split(/\s+/)[0]}!</h1>
        <p className="text-muted-foreground">{line || `${membership.roles.length ? membership.roles.map((r) => ROLE_LABEL[r] ?? r).join(' · ') : 'Sem papel de acesso atribuído.'} em ${membership.name}`}</p>
      </div>
      {gaps && gaps.length > 0 && (
        <Link to={`${orgBase(membership.slug)}/perfil`} className="block" title={`Faltam: ${gaps.join(', ')}`}>
          <Card className="flex items-center gap-3 border-primary/40 bg-primary/5 p-4 transition hover:bg-primary/10">
            <UserRound className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <p className="flex-1 font-semibold">Termine seu perfil</p>
            <ChevronRight className="h-5 w-5 shrink-0 text-primary" aria-hidden />
          </Card>
        </Link>
      )}
      <MyStatus orgId={membership.organization_id} memberId={membership.member_id} slug={membership.slug} staff={isStaff && !isDirection} direction={isDirection} />
      <BirthdaysToday orgId={membership.organization_id} tz={membership.timezone} />
      <UpcomingEvents orgId={membership.organization_id} memberId={membership.member_id} slug={membership.slug} tz={membership.timezone} filterByMine={!isDirection} />
      {isDirection && <DirectionDashboard orgId={membership.organization_id} />}
    </div>
  )
}
