import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Card, EmptyState, Label, Select, Skeleton, cn } from '@/components/ui/primitives'
import { friendlyError } from '@/core/errors'
import { useOrgId } from '@/core/organization'
import { usePermission } from '@/core/permissions'
import { supabase } from '@/core/supabase'
import { useSelectedCycle } from '@/modules/cycles/SelectedCycle'
import { MemberLink } from '@/modules/members/MemberLink'
import { useClassMembers, useInstrumentCatalog, useMySectionIds, useStatuses, type Status } from './attendanceData'
import { buildGrid, cellKey, nextStatus, type Grid, type GridMember } from './attendanceTable'

/**
 * Tabela de presença: alunos nas linhas, aulas já encerradas nas colunas, percentual logo depois do nome.
 * Professor/Monitor vê todos, mas abre no próprio grupo; corrige tocando na célula (salva na hora).
 * Só a Direção marca se uma data conta (a data que não conta sai do percentual e dos Relatórios de presença).
 */
export function AttendanceTablePage() {
  const orgId = useOrgId()
  const qc = useQueryClient()
  const { cycle, cycleId } = useSelectedCycle()
  const canRecord = usePermission('attendance.record', 'group')
  const canCount = usePermission('events.manage')
  const statuses = useStatuses()
  const catalog = useInstrumentCatalog()
  const mine = useMySectionIds(cycleId)
  const sections = useMemo(() => {
    const m = new Map<string, string>()
    for (const i of catalog.data?.all ?? []) m.set(i.section_id, i.section)
    return [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [catalog.data])

  // Naipe: '' = todos; 'mine' = meu grupo (padrão de quem ministra aula); senão o id do naipe.
  const [naipe, setNaipe] = useState<string | null>(null)
  const myIds = mine.data ?? new Set<string>()
  const effNaipe = naipe ?? (myIds.size > 0 ? 'mine' : '')
  const [month, setMonth] = useState('')
  useEffect(() => { setMonth('') }, [cycleId])
  // Instrumento (nome, dentro do naipe escolhido) e situação no ciclo (ativo/inativo).
  const [inst, setInst] = useState('')
  const [situ, setSitu] = useState<'' | 'active' | 'inactive'>('')
  const classMembers = useClassMembers(cycleId)
  const activeIds = useMemo(() => new Set((classMembers.data ?? []).filter((r) => r.is_active).map((r) => r.member_id)), [classMembers.data])
  const sectionOfInst = new Map((catalog.data?.all ?? []).map((i) => [i.name, i.section_id]))

  const key = ['attendance-grid', orgId, cycle?.starts_on, cycle?.ends_on]
  const grid = useQuery({
    queryKey: key,
    enabled: Boolean(cycle),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('attendance_grid', { p_org: orgId, p_from: cycle!.starts_on, p_to: cycle!.ends_on })
      if (error) throw error
      return data as Grid
    },
  })
  const staff = useQuery({
    queryKey: ['staff-ids-cycle', orgId, cycleId],
    enabled: Boolean(cycleId),
    queryFn: async () => {
      const { data, error } = await supabase.from('staff_assignments').select('member_id').eq('organization_id', orgId).eq('cycle_id', cycleId!).is('valid_to', null).in('staff_kind', ['professor', 'monitor']).limit(3000)
      if (error) throw error
      return new Set((data ?? []).map((r) => r.member_id as string))
    },
  })

  const sectionFilter = effNaipe === 'mine' ? myIds : effNaipe ? new Set([effNaipe]) : null
  const presentIds = new Set((statuses.data ?? []).filter((s) => s.counts_as_present).map((s) => s.id))
  const instOptions = [...new Set((grid.data?.members ?? []).flatMap((m) => (m.instruments ?? '').split(', ').filter(Boolean)))]
    .filter((n) => !sectionFilter || sectionFilter.has(sectionOfInst.get(n) ?? ''))
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const instEff = instOptions.includes(inst) ? inst : ''
  const include = (m: GridMember) =>
    (!instEff || (m.instruments ?? '').split(', ').includes(instEff))
    && (!situ || (situ === 'active') === activeIds.has(m.id))
  const view = grid.data ? buildGrid(grid.data, { sections: sectionFilter, month, exclude: staff.data, presentIds, include }) : null

  const setCell = useMutation({
    mutationFn: async (v: { activity: string; member: string; status: Status | null }) => {
      const { error } = v.status
        ? await supabase.rpc('set_attendance', { p_activity: v.activity, p_member: v.member, p_status_key: v.status.key, p_notes: null })
        : await supabase.rpc('clear_attendance', { p_activity: v.activity, p_member: v.member })
      if (error) throw error
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<Grid>(key)
      if (prev) {
        const records = prev.records.filter((r) => !(r.a === v.activity && r.m === v.member))
        if (v.status) records.push({ a: v.activity, m: v.member, s: v.status.id })
        qc.setQueryData<Grid>(key, { ...prev, records })
      }
      return { prev }
    },
    onError: (e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); toast.error(friendlyError(e)) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['report'] }); qc.invalidateQueries({ queryKey: ['report-people'] }) },
  })
  const setCounts = useMutation({
    mutationFn: async (v: { activity: string; counts: boolean }) => {
      const { error } = await supabase.rpc('set_activity_counts', { p_activity: v.activity, p_counts: v.counts })
      if (error) throw error
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<Grid>(key)
      if (prev) qc.setQueryData<Grid>(key, { ...prev, activities: prev.activities.map((a) => (a.id === v.activity ? { ...a, counts: v.counts } : a)) })
      return { prev }
    },
    onError: (e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); toast.error(friendlyError(e)) },
    onSuccess: (_d, v) => { toast.success(v.counts ? 'A data volta a contar.' : 'A data não conta mais (vale também nos Relatórios de presença).') },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['report'] }); qc.invalidateQueries({ queryKey: ['report-people'] }) },
  })

  const byId = new Map((statuses.data ?? []).map((s) => [s.id, s]))
  const cellClass = (s: Status | undefined) =>
    !s ? 'text-muted-foreground' : s.counts_as_present ? 'bg-success/15 text-success' : s.key === 'justified' ? 'bg-warning/20 text-warning' : 'bg-destructive/10 text-destructive'
  const pctClass = (p: number) => (p < 60 ? 'text-destructive' : p < 80 ? 'text-warning' : 'text-success')

  return (
    <div className="space-y-4">
      <Card className="grid grid-cols-2 gap-2 p-3 lg:grid-cols-4">
        <div className="space-y-1.5"><Label htmlFor="pt-naipe">Naipe</Label>
          <Select id="pt-naipe" value={effNaipe} onChange={(e) => setNaipe(e.target.value)}>
            {myIds.size > 0 && <option value="mine">Meu grupo</option>}
            <option value="">Todos os naipes</option>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select></div>
        <div className="space-y-1.5"><Label htmlFor="pt-inst">Instrumento</Label>
          <Select id="pt-inst" value={instEff} onChange={(e) => setInst(e.target.value)}>
            <option value="">Todos os instrumentos</option>
            {instOptions.map((n) => <option key={n} value={n}>{n}</option>)}
          </Select></div>
        <div className="space-y-1.5"><Label htmlFor="pt-situ">Situação</Label>
          <Select id="pt-situ" value={situ} onChange={(e) => setSitu(e.target.value as typeof situ)}>
            <option value="">Ativos e inativos</option>
            <option value="active">Ativos</option>
            <option value="inactive">Inativos</option>
          </Select></div>
        <div className="space-y-1.5"><Label htmlFor="pt-mes">Mês</Label>
          <Select id="pt-mes" value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">Todos os meses</option>
            {(view?.months ?? []).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </Select></div>
      </Card>

      {(grid.isLoading || statuses.isLoading) && <Skeleton className="h-48" />}
      {grid.isError && <Card className="p-3 text-destructive">{friendlyError(grid.error)}</Card>}
      {view && view.rows.length === 0 && <EmptyState>Nenhuma presença registrada em aulas já encerradas com estes filtros.</EmptyState>}

      {view && view.rows.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">
            {view.total.records ? `${view.total.present} presenças em ${view.total.records} registros (${Math.round((100 * view.total.present) / view.total.records)}%)` : 'Nenhuma data contando.'}
            {canRecord && ' Toque numa célula para corrigir.'}
          </p>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 w-36 min-w-36 max-w-36 border-b bg-card px-2 py-2 text-left font-semibold">Aluno</th>
                  <th className="sticky left-36 z-10 w-14 min-w-14 whitespace-nowrap border-b border-r bg-card px-2 py-2 text-center font-semibold">%</th>
                  {view.cols.map((c) => (
                    <th key={c.id} className={cn('border-b px-1 py-1 text-center font-medium', !c.counts && 'text-muted-foreground')} title={c.title}>
                      <span className="block whitespace-nowrap">{c.label}</span>
                      {c.time && <span className="block text-xs font-normal text-muted-foreground">{c.time}</span>}
                      {canCount
                        ? <button type="button" title={c.counts ? 'Conta no percentual. Toque para não contar.' : 'Não conta no percentual. Toque para voltar a contar.'}
                            className={cn('mt-0.5 block w-full whitespace-nowrap rounded px-1 text-xs font-normal', c.counts ? 'text-muted-foreground hover:underline' : 'text-destructive line-through')}
                            onClick={() => setCounts.mutate({ activity: c.id, counts: !c.counts })}>conta</button>
                        : !c.counts && <span title="Não conta no percentual" className="block whitespace-nowrap text-xs font-normal text-destructive line-through">conta</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="sticky left-0 z-10 w-36 min-w-36 max-w-36 border-b bg-card px-2 py-1.5">
                      <MemberLink id={r.id} className="font-medium">{r.name}</MemberLink>
                      {r.instruments && <span className="block text-xs text-muted-foreground">{r.instruments}</span>}
                    </td>
                    <td className={cn('sticky left-36 z-10 w-14 min-w-14 whitespace-nowrap border-b border-r bg-card px-2 text-center font-semibold', r.records ? pctClass(r.pct) : 'text-muted-foreground')}>
                      {r.records ? `${r.pct}%` : '–'}
                    </td>
                    {view.cols.map((c) => {
                      const s = byId.get(r.cells.get(cellKey(c.id, r.id)) ?? '')
                      const label = s ? s.name.charAt(0).toUpperCase() : '·'
                      return (
                        <td key={c.id} className="border-b px-1 py-1 text-center">
                          {canRecord
                            ? <button type="button" title={`${r.name} · ${c.label}: ${s?.name ?? 'sem registro'}`}
                                className={cn('inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs font-semibold', cellClass(s), !c.counts && 'opacity-50 line-through')}
                                onClick={() => setCell.mutate({ activity: c.id, member: r.id, status: nextStatus(statuses.data ?? [], s?.id) })}>{label}</button>
                            : <span title={s?.name ?? 'sem registro'} className={cn('inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs font-semibold', cellClass(s), !c.counts && 'opacity-50 line-through')}>{label}</span>}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            {(statuses.data ?? []).map((s) => `${s.name.charAt(0).toUpperCase()} = ${s.name}`).join(' · ')} · “·” = sem registro. Datas com “conta” tachado ficam fora do percentual.
          </p>
        </>
      )}
    </div>
  )
}
