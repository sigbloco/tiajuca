// Tabela de presença: lógica pura (montagem da grade a partir do attendance_grid, filtros e percentual).

export interface GridActivity { id: string; date: string; start_time: string | null; title: string; counts: boolean }
export interface GridMember { id: string; name: string; section_ids: string[]; instruments: string | null }
export interface GridRecord { a: string; m: string; s: string }
export interface Grid { activities: GridActivity[]; members: GridMember[]; records: GridRecord[] }

export interface GridCol { id: string; label: string; time: string | null; title: string; counts: boolean; month: string }
export interface GridRow { id: string; name: string; instruments: string | null; cells: Map<string, string>; records: number; present: number; pct: number }

export const cellKey = (activity: string, member: string) => `${activity}|${member}`

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const monthLabel = (key: string) => { const m = MONTHS[Number(key.slice(5, 7)) - 1] ?? key; return `${m.charAt(0).toUpperCase()}${m.slice(1)} de ${key.slice(0, 4)}` }

/**
 * Monta a grade. Linhas: quem tem registro e passa no filtro de naipe (sem os da equipe); colunas: só as aulas com
 * algum registro dessas linhas (no mês escolhido). Percentual = presentes ÷ registros, só nas datas que contam.
 */
export function buildGrid(g: Grid, opts: { sections: Set<string> | null; month: string; exclude?: Set<string>; presentIds: Set<string>; /** Filtro extra por pessoa (instrumento, situação). */ include?: (m: GridMember) => boolean }) {
  const months = [...new Set(g.activities.map((a) => a.date.slice(0, 7)))].sort().map((key) => ({ key, label: monthLabel(key) }))
  const members = g.members.filter((m) => !opts.exclude?.has(m.id) && (!opts.sections || m.section_ids.some((s) => opts.sections!.has(s))) && (!opts.include || opts.include(m)))
  const memberIds = new Set(members.map((m) => m.id))
  const acts = g.activities.filter((a) => !opts.month || a.date.startsWith(opts.month))
  const actIds = new Set(acts.map((a) => a.id))
  const recs = g.records.filter((r) => memberIds.has(r.m) && actIds.has(r.a))
  const usedActs = new Set(recs.map((r) => r.a))
  const perDay = new Map<string, number>()
  for (const a of acts) if (usedActs.has(a.id)) perDay.set(a.date, (perDay.get(a.date) ?? 0) + 1)
  const cols: GridCol[] = acts.filter((a) => usedActs.has(a.id)).map((a) => ({
    id: a.id, label: `${a.date.slice(8, 10)}/${a.date.slice(5, 7)}`,
    time: (perDay.get(a.date) ?? 0) > 1 && a.start_time ? a.start_time.slice(0, 5) : null,
    title: a.title, counts: a.counts, month: a.date.slice(0, 7),
  }))
  const counting = new Set(cols.filter((c) => c.counts).map((c) => c.id))
  const byMember = new Map<string, GridRecord[]>()
  for (const r of recs) byMember.set(r.m, [...(byMember.get(r.m) ?? []), r])
  const rows: GridRow[] = members.filter((m) => byMember.has(m.id)).map((m) => {
    const mine = byMember.get(m.id)!
    const cells = new Map(mine.map((r) => [cellKey(r.a, r.m), r.s]))
    const valid = mine.filter((r) => counting.has(r.a))
    const present = valid.filter((r) => opts.presentIds.has(r.s)).length
    return { id: m.id, name: m.name, instruments: m.instruments, cells, records: valid.length, present, pct: valid.length ? Math.round((100 * present) / valid.length) : 0 }
  })
  const total = rows.reduce((t, r) => ({ records: t.records + r.records, present: t.present + r.present }), { records: 0, present: 0 })
  return { cols, rows, months, total }
}

/** Próximo status ao tocar na célula: na ordem dos status e, depois do último, "sem registro" (null). */
export function nextStatus<S extends { id: string }>(statuses: S[], current: string | undefined): S | null {
  if (!statuses.length) return null
  if (!current) return statuses[0]
  const i = statuses.findIndex((s) => s.id === current)
  return i < 0 ? statuses[0] : statuses[i + 1] ?? null
}
