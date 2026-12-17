import { ProgressiveList } from '@/components/shared/LoadMore'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MemberLink } from '@/modules/members/MemberLink'
import { MemberAvatar } from '@/modules/members/MemberAvatar'
import { shortName } from '@/core/format'
import { ArrowUpCircle, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useMyReleases } from '@/modules/access/pageReleaseData'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Card, EmptyState, Label, Select, Skeleton } from '@/components/ui/primitives'
import { friendlyError } from '@/core/errors'
import { formatDateTime } from '@/core/format'
import { useOrgId, useOrganization } from '@/core/organization'
import { usePermission } from '@/core/permissions'
import { supabase } from '@/core/supabase'
import { MemberPicker } from '@/modules/members/MemberPicker'
import { useCatalog } from '@/modules/structure/CatalogEditor'
import { useSelectedCycle } from './SelectedCycle'
import { setMemberCycleStatus } from './service'
import { orgBase } from '@/core/hosts'

interface WaitRow {
  id: string
  member_id: string
  waitlisted_at: string | null
  members: { full_name: string; display_name: string | null } | null
  instruments: { name: string } | null
}

export function WaitlistPage() {
  const orgId = useOrgId()
  const { membership } = useOrganization()
  const qc = useQueryClient()
  const canManage = usePermission('member_cycles.manage', 'group')
  const canForce = usePermission('capacity.manage')
  const canSeeVagas = usePermission('capacity.read')
  const released = useMyReleases().released('naipes') // Vagas fica dentro de Naipes e instrumentos
  const instruments = useCatalog('instruments')
  const { cycleId } = useSelectedCycle()
  const [memberId, setMemberId] = useState('')
  const [instrumentId, setInstrumentId] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['waitlist', orgId, cycleId],
    enabled: Boolean(cycleId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('member_cycles')
        .select('id, member_id, waitlisted_at, members!inner(full_name, display_name, archived_at), instruments(name), member_cycle_statuses!inner(is_waitlist)')
        .eq('organization_id', orgId)
        .eq('cycle_id', cycleId)
        .eq('member_cycle_statuses.is_waitlist', true)
        .is('members.archived_at', null) // quem foi para a lixeira sai da fila
        .order('waitlisted_at', { ascending: true })
      if (error) throw error
      return (data ?? []) as unknown as WaitRow[]
    },
  })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['waitlist', orgId] })
    qc.invalidateQueries({ queryKey: ['capacity', orgId] })
  }

  const promote = useMutation({
    mutationFn: (v: { member: string; force?: boolean }) => setMemberCycleStatus({ member: v.member, cycle: cycleId, status: 'active', force: v.force }),
    onSuccess: () => {
      toast.success('Integrante promovido para ativo.')
      refresh()
    },
    onError: (e, v) => {
      const msg = friendlyError(e)
      if (canForce && /lotado/i.test(msg) && !v.force) {
        toast.error(msg, { action: { label: 'Autorizar exceção', onClick: () => promote.mutate({ member: v.member, force: true }) } })
      } else toast.error(msg)
    },
  })
  const enqueue = useMutation({
    mutationFn: () => setMemberCycleStatus({ member: memberId, cycle: cycleId, status: 'waitlist', waitlistInstrument: instrumentId || undefined }),
    onSuccess: () => {
      toast.success('Adicionado à lista de espera.')
      setMemberId('')
      refresh()
    },
    onError: (e) => toast.error(friendlyError(e)),
  })

  return (
    <div className="space-y-4">
      {canSeeVagas && (released
        ? <Button asChild variant="outline" className="w-full"><Link to={`${orgBase(membership?.slug)}/vagas`}><UsersRound className="h-4 w-4" /> Vagas</Link></Button>
        : <Button variant="outline" className="w-full opacity-50" disabled title="Ainda não liberado para o seu perfil"><UsersRound className="h-4 w-4" /> Vagas</Button>)}

      {canManage && cycleId && (
        <Card className="space-y-3 p-4">
          <h3>Adicionar à fila</h3>
          <MemberPicker value={memberId} onChange={setMemberId} />
          <div className="space-y-1.5">
            <Label htmlFor="wl-instrument">Instrumento desejado</Label>
            <Select id="wl-instrument" value={instrumentId} onChange={(e) => setInstrumentId(e.target.value)}>
              <option value="">Qualquer / não informado</option>
              {instruments.data?.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
          <Button disabled={!memberId || enqueue.isPending} onClick={() => enqueue.mutate()}>Adicionar</Button>
        </Card>
      )}

      {isLoading && <Skeleton className="h-24" />}
      {data?.length === 0 && <EmptyState>Ninguém na lista de espera deste ciclo.</EmptyState>}
      <div className="grid gap-2">
        <ProgressiveList items={(data) ?? []} render={(r, i) => (
          <Card key={r.id} className="flex items-center justify-between gap-3 p-3">
            <MemberAvatar memberId={r.member_id} name={r.members?.full_name} />
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold">{i + 1}. <MemberLink id={r.member_id}>{shortName(r.members?.full_name, r.members?.display_name)}</MemberLink></p>
              <p className="text-muted-foreground">
                {r.instruments?.name ?? 'Instrumento não informado'} · desde {formatDateTime(r.waitlisted_at, membership?.timezone)}
              </p>
            </div>
            {canManage && (
              <Button size="sm" disabled={promote.isPending} onClick={() => promote.mutate({ member: r.member_id })}>
                <ArrowUpCircle className="h-4 w-4" /> Promover
              </Button>
            )}
          </Card>
        )} />
      </div>
    </div>
  )
}
