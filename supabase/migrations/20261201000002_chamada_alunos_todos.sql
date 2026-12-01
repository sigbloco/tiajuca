-- Chamada: quem registra presença de qualquer integrante (Professor/Monitor com atribuição no ciclo atual) precisa saber quem é aluno
-- em todos os naipes. Antes a tela usava list_member_categories e cycle_participations, que seguem o escopo de grupo do cadastro;
-- na aula, os alunos de fora do grupo sumiam da chamada (e os botões dos outros instrumentos também).
-- attendance_class_members devolve só o necessário para a chamada: categorias do ciclo, se está ativo e os instrumentos.

create or replace function public.attendance_class_members(p_org uuid, p_cycle uuid)
 returns table(member_id uuid, category_id uuid, category_name text, is_extra boolean, is_active boolean, instrument_ids uuid[])
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
#variable_conflict use_column
declare v_read text; v_rec text;
begin
  v_read := public.permission_scope_of(p_org, 'attendance.read')::text;
  v_rec := public.permission_scope_of(p_org, 'attendance.record')::text;
  if not (coalesce(v_read, '') = 'org' or coalesce(v_rec, '') = 'org'
          or (v_rec = 'group' and public.can_record_attendance_for(p_org, public.current_member_id(p_org)))) then
    raise exception 'Sem permissão para a chamada.' using errcode = '42501';
  end if;
  return query
  with cats as (
    select a.member_id, c.id as category_id, c.name as category_name, false as is_extra
      from public.cycle_fee_assignments a join public.fee_categories c on c.id = a.fee_category_id
     where a.organization_id = p_org and a.cycle_id = p_cycle
    union all
    select e.member_id, c.id, c.name, true
      from public.cycle_extra_categories e join public.fee_categories c on c.id = e.fee_category_id
     where e.organization_id = p_org and e.cycle_id = p_cycle
  )
  select k.member_id, k.category_id, k.category_name, k.is_extra,
         exists (select 1 from public.member_cycles mc join public.member_cycle_statuses s on s.id = mc.status_id and s.counts_as_active
                  where mc.member_id = k.member_id and mc.cycle_id = p_cycle),
         coalesce((select array_agg(distinct p.instrument_id) from public.cycle_participations p
                    where p.member_id = k.member_id and p.cycle_id = p_cycle and p.instrument_id is not null), '{}'::uuid[])
    from cats k
    join public.members m on m.id = k.member_id and m.organization_id = p_org;
end $function$;
revoke all on function public.attendance_class_members(uuid, uuid) from public, anon;
grant execute on function public.attendance_class_members(uuid, uuid) to authenticated;
