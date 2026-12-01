-- Presença em tabela (alunos × datas).
-- 1) Professor/Monitor vê a presença de toda a organização (antes: só o grupo). A tela abre no grupo dele por padrão.
-- 2) Data que não conta: activities.counts_in_report; só quem gerencia eventos na organização toda (Direção/Titular) muda.
--    Data que não conta sai dos Relatórios de presença (_att_base) e do percentual da tabela.
-- 3) attendance_grid: atividades com chamada já encerradas no período, quem tem registro nelas e os registros.

-- 1. Leitura da presença: Professor/Monitor passa a "organização".
update public.role_permissions rp set scope = 'org'
  from public.access_roles ar
 where ar.id = rp.access_role_id and ar.key = 'professor' and rp.permission_key = 'attendance.read' and rp.scope = 'group';

create or replace function public.seed_org_defaults(p_org uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare r record;
begin
  insert into public.access_roles (organization_id, key, name, rank, is_system) values
    (p_org, 'direcao',    'Direção',           40, true),
    (p_org, 'professor',  'Professor/Monitor', 30, true),
    (p_org, 'integrante', 'Integrante',        10, true)
  on conflict (organization_id, key) do nothing;

  -- Direção: todas as permissões, escopo organização.
  insert into public.role_permissions (access_role_id, permission_key, scope)
  select ar.id, p.key, 'org' from public.access_roles ar cross join public.permissions p
  where ar.organization_id = p_org and ar.key = 'direcao'
  on conflict do nothing;

  -- Demais papéis. 'professor' é o papel único Professor/Monitor (vê a presença de todos; registra a de qualquer um com atribuição no ciclo).
  for r in
    select * from (values
      ('professor','members.read','group'), ('professor','member_cycles.read','group'),
      ('professor','member_cycles.manage','group'), ('professor','capacity.read','org'),
      ('professor','events.read','org'), ('professor','events.manage','group'),
      ('professor','attendance.read','org'), ('professor','attendance.record','group'),
      ('professor','repertoire.read','org'), ('professor','billing.read','own'),
      ('professor','staff_payments.read','own'), ('professor','pix.manage','own'),
      ('integrante','members.read','own'), ('integrante','events.read','org'),
      ('integrante','attendance.read','own'), ('integrante','repertoire.read','org'),
      ('integrante','billing.read','own')
    ) as t(role_key, perm, scope)
  loop
    insert into public.role_permissions (access_role_id, permission_key, scope)
    select ar.id, r.perm, r.scope::public.permission_scope
    from public.access_roles ar where ar.organization_id = p_org and ar.key = r.role_key
    on conflict do nothing;
  end loop;

  insert into public.org_settings (organization_id, key, value) values
    (p_org, 'member_directory_visibility', '"all_members"'::jsonb),
    (p_org, 'billing_due_day', '10'::jsonb),
    (p_org, 'minimum_member_age', '18'::jsonb)
  on conflict do nothing;
end $function$;

-- 2. Data que conta.
alter table public.activities add column if not exists counts_in_report boolean not null default true;
comment on column public.activities.counts_in_report is 'Presença desta data entra nos relatórios e no percentual da tabela de presença. Só a Direção muda (set_activity_counts).';

create or replace function public.guard_activity_counts()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if new.counts_in_report is distinct from old.counts_in_report and auth.uid() is not null
     and coalesce(public.permission_scope_of(new.organization_id, 'events.manage')::text, '') <> 'org' then
    raise exception 'Só a Direção marca se uma data conta na presença.' using errcode = '42501';
  end if;
  return new;
end $function$;
revoke all on function public.guard_activity_counts() from public, anon, authenticated;

drop trigger if exists activities_guard_counts on public.activities;
create trigger activities_guard_counts before update of counts_in_report on public.activities
  for each row execute function public.guard_activity_counts();

create or replace function public.set_activity_counts(p_activity uuid, p_counts boolean)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_org uuid;
begin
  select organization_id into v_org from public.activities where id = p_activity;
  if v_org is null then raise exception 'Evento não encontrado.' using errcode = 'P0002'; end if;
  if coalesce(public.permission_scope_of(v_org, 'events.manage')::text, '') <> 'org' then
    raise exception 'Só a Direção marca se uma data conta na presença.' using errcode = '42501';
  end if;
  update public.activities set counts_in_report = coalesce(p_counts, true) where id = p_activity;
end $function$;
revoke all on function public.set_activity_counts(uuid, boolean) from public, anon;
grant execute on function public.set_activity_counts(uuid, boolean) to authenticated;

-- Relatórios: data que não conta fica de fora.
create or replace function public._att_base(p_org uuid, p_from date, p_to date)
 returns table(member_id uuid, activity_id uuid, activity_date date, start_time time without time zone, cycle_id uuid, title text, present boolean)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
#variable_conflict use_column

declare v_scope text;
begin
  v_scope := public.permission_scope_of(p_org, 'attendance.read')::text;
  if v_scope is null or v_scope = 'own' then
    raise exception 'Sem permissão para relatórios de presença.' using errcode = '42501';
  end if;
  return query
  select ea.member_id, a.id, a.activity_date, a.start_time, a.cycle_id, a.title, st.counts_as_present
  from public.event_attendance ea
  join public.activities a on a.id = ea.activity_id and a.status <> 'cancelled' and a.counts_in_report and a.activity_date between p_from and p_to
  join public.attendance_statuses st on st.id = ea.status_id
  where ea.organization_id = p_org and (v_scope = 'org' or public.is_in_my_group(p_org, ea.member_id));
end $function$;

-- 3. Tabela da presença.
create or replace function public.attendance_grid(p_org uuid, p_from date, p_to date)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare v_scope text; v_now timestamp;
begin
  v_scope := public.permission_scope_of(p_org, 'attendance.read')::text;
  if v_scope is null or v_scope = 'own' then
    raise exception 'Sem permissão para a tabela de presença.' using errcode = '42501';
  end if;
  select now() at time zone coalesce(nullif(o.timezone, ''), 'America/Sao_Paulo') into v_now from public.organizations o where o.id = p_org;
  return (
    with acts as (
      select a.id, a.activity_date, a.start_time, a.end_time, a.title, a.counts_in_report
        from public.activities a
       where a.organization_id = p_org and a.has_attendance and a.status <> 'cancelled'
         and a.activity_date between p_from and p_to
         -- só depois do fim da aula (sem horário: depois do dia)
         and (a.activity_date + coalesce(a.end_time, a.start_time, time '23:59')) <= v_now
    ), recs as (
      select ea.activity_id, ea.member_id, ea.status_id
        from public.event_attendance ea join acts on acts.id = ea.activity_id
       where ea.organization_id = p_org and (v_scope = 'org' or public.is_in_my_group(p_org, ea.member_id))
    ), mem as (
      select m.id, coalesce(m.display_name, m.full_name) as name,
             coalesce((select array_agg(distinct i.section_id) from public.member_artistic_links l join public.instruments i on i.id = l.instrument_id
                        where l.member_id = m.id and l.ended_at is null), '{}'::uuid[]) as section_ids,
             (select string_agg(distinct i.name, ', ' order by i.name) from public.member_artistic_links l join public.instruments i on i.id = l.instrument_id
               where l.member_id = m.id and l.ended_at is null) as instruments
        from public.members m
       where m.organization_id = p_org and m.id in (select r.member_id from recs r)
    )
    select jsonb_build_object(
      'activities', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'date', x.activity_date, 'start_time', x.start_time, 'title', x.title, 'counts', x.counts_in_report)
                                               order by x.activity_date, x.start_time nulls first, x.title) from acts x), '[]'::jsonb),
      'members', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'section_ids', y.section_ids, 'instruments', y.instruments)
                                            order by lower(y.name)) from mem y), '[]'::jsonb),
      'records', coalesce((select jsonb_agg(jsonb_build_object('a', z.activity_id, 'm', z.member_id, 's', z.status_id)) from recs z), '[]'::jsonb)));
end $function$;
revoke all on function public.attendance_grid(uuid, date, date) from public, anon;
grant execute on function public.attendance_grid(uuid, date, date) to authenticated;
