import { describe, expect, it } from 'vitest'
import { buildGrid, cellKey, nextStatus, type Grid } from './attendanceTable'

const g: Grid = {
  activities: [
    { id: 'a1', date: '2026-10-07', start_time: '19:00:00', title: 'Aula', counts: true },
    { id: 'a2', date: '2026-10-14', start_time: '19:00:00', title: 'Aula', counts: false },
    { id: 'a3', date: '2026-11-04', start_time: '18:00:00', title: 'Aula sopro', counts: true },
    { id: 'a4', date: '2026-11-04', start_time: '20:00:00', title: 'Aula percussão', counts: true },
    { id: 'a5', date: '2026-11-11', start_time: null, title: 'Ensaio sem ninguém', counts: true },
  ],
  members: [
    { id: 'm1', name: 'Aluna A', section_ids: ['perc'], instruments: 'Caixa' },
    { id: 'm2', name: 'Aluno B', section_ids: ['sopro'], instruments: 'Trompete' },
    { id: 'p1', name: 'Prof', section_ids: ['perc'], instruments: 'Caixa' },
  ],
  records: [
    { a: 'a1', m: 'm1', s: 'P' }, { a: 'a2', m: 'm1', s: 'F' }, { a: 'a4', m: 'm1', s: 'F' },
    { a: 'a3', m: 'm2', s: 'P' }, { a: 'a1', m: 'p1', s: 'P' },
  ],
}
const presentIds = new Set(['P'])

describe('tabela de presença', () => {
  it('percentual só com as datas que contam e sem a equipe', () => {
    const v = buildGrid(g, { sections: null, month: '', exclude: new Set(['p1']), presentIds })
    expect(v.rows.map((r) => r.name)).toEqual(['Aluna A', 'Aluno B'])
    const a = v.rows[0]
    expect([a.records, a.present, a.pct]).toEqual([2, 1, 50]) // a2 não conta
    expect(a.cells.get(cellKey('a2', 'm1'))).toBe('F')
    expect(v.total).toEqual({ records: 3, present: 2 })
  })
  it('colunas só com registro; horário aparece quando há duas aulas no dia', () => {
    const v = buildGrid(g, { sections: null, month: '', exclude: new Set(['p1']), presentIds })
    expect(v.cols.map((c) => c.id)).toEqual(['a1', 'a2', 'a3', 'a4'])
    expect(v.cols.find((c) => c.id === 'a3')?.time).toBe('18:00')
    expect(v.cols.find((c) => c.id === 'a1')?.time).toBeNull()
    expect(v.cols[0].label).toBe('07/10')
  })
  it('filtra por naipe e por mês', () => {
    const perc = buildGrid(g, { sections: new Set(['perc']), month: '', exclude: new Set(['p1']), presentIds })
    expect(perc.rows.map((r) => r.id)).toEqual(['m1'])
    expect(perc.cols.map((c) => c.id)).toEqual(['a1', 'a2', 'a4'])
    const nov = buildGrid(g, { sections: null, month: '2026-11', exclude: new Set(['p1']), presentIds })
    expect(nov.cols.map((c) => c.id)).toEqual(['a3', 'a4'])
    expect(nov.months.map((m) => m.label)).toEqual(['Outubro de 2026', 'Novembro de 2026'])
  })
  it('filtro extra por pessoa (instrumento, situação)', () => {
    const v = buildGrid(g, { sections: null, month: '', exclude: new Set(['p1']), presentIds, include: (m) => (m.instruments ?? '').split(', ').includes('Trompete') })
    expect(v.rows.map((r) => r.id)).toEqual(['m2'])
    expect(v.cols.map((c) => c.id)).toEqual(['a3'])
  })
  it('toque na célula percorre os status e termina em "sem registro"', () => {
    const st = [{ id: 'P' }, { id: 'F' }, { id: 'J' }]
    expect(nextStatus(st, undefined)?.id).toBe('P')
    expect(nextStatus(st, 'P')?.id).toBe('F')
    expect(nextStatus(st, 'J')).toBeNull()
  })
})
