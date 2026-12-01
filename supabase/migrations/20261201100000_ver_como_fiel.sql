-- "Ver como" fiel: o banco responde como a pessoa escolhida, só para leitura.
-- O app manda o cabeçalho x-view-as (id do integrante). view_uid() só o aceita se quem está logado de verdade tiver
-- roles.manage na organização inteira (Titular/Direção, ativo) e a pessoa for da mesma organização, com conta.
-- Só leitura: numa transação que grava (POST/PATCH/DELETE, RPC volátil), com o cabeçalho válido, view_uid() recusa.
-- As funções de identidade de leitura (STABLE) passam a usar view_uid(); as que gravam e a auditoria continuam com auth.uid().
-- get_my_memberships continua com o usuário real (o app precisa do acesso verdadeiro para mostrar a barra).
-- log_view_as registra na auditoria quem visualizou como quem.

create or replace function public.view_uid()
 returns uuid
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare v_real uuid := auth.uid(); v_cache text; v_hdr text; v_uid uuid;
begin
  if v_real is null then return null; end if;
  -- Resultado guardado na transação (uma consulta pode chamar isto em cada linha); a chave inclui o usuário real.
  v_cache := current_setting('app.view_uid', true);
  if coalesce(v_cache, '') <> '' and split_part(v_cache, '|', 1) = v_real::text then
    v_uid := nullif(split_part(v_cache, '|', 2), '')::uuid;
  else
    begin
      v_hdr := (nullif(current_setting('request.headers', true), '')::json) ->> 'x-view-as';
    exception when others then v_hdr := null;
    end;
    if v_hdr ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      select t.user_id into v_uid
        from public.members t
       where t.id = v_hdr::uuid and t.archived_at is null and t.user_id is not null and t.user_id <> v_real
         and exists (
           select 1 from public.members me
             join public.member_access_roles mar on mar.member_id = me.id and mar.revoked_at is null
             join public.role_permissions rp on rp.access_role_id = mar.access_role_id
            where me.organization_id = t.organization_id and me.user_id = v_real and me.archived_at is null
              and rp.permission_key = 'roles.manage' and rp.scope = 'org'
              and not public.member_is_inactive(me.id));
    end if;
    perform set_config('app.view_uid', v_real::text || '|' || coalesce(v_uid::text, ''), true);
  end if;
  if v_uid is null then return v_real; end if;
  if current_setting('transaction_read_only', true) is distinct from 'on' then
    raise exception 'No modo “ver como” nada é gravado. Saia da visualização para salvar.' using errcode = '42501';
  end if;
  return v_uid;
end $function$;
revoke all on function public.view_uid() from public, anon, authenticated;

create or replace function public.log_view_as(p_member uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_org uuid;
begin
  select organization_id into v_org from public.members where id = p_member;
  if v_org is null then raise exception 'Integrante não encontrado.' using errcode = 'P0002'; end if;
  if coalesce(public.permission_scope_of(v_org, 'roles.manage')::text, '') <> 'org' then
    raise exception 'Sem permissão para visualizar como outra pessoa.' using errcode = '42501';
  end if;
  insert into public.audit_logs (organization_id, actor_user_id, actor_member_id, action, entity_type, entity_id)
  values (v_org, auth.uid(), public.current_member_id(v_org), 'view_as', 'members', p_member::text);
end $function$;
revoke all on function public.log_view_as(uuid) from public, anon;
grant execute on function public.log_view_as(uuid) to authenticated;

-- Funções de identidade de leitura: auth.uid() → view_uid() (o resto do corpo é o de produção, sem mudança).

CREATE OR REPLACE FUNCTION public.caller_has_role(p_org uuid, p_keys text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.members m
    join public.member_access_roles mar on mar.member_id = m.id and mar.revoked_at is null
    join public.access_roles ar on ar.id = mar.access_role_id and ar.key = any (p_keys)
    where m.organization_id = p_org and m.user_id = public.view_uid() and m.archived_at is null
      and not public.member_is_inactive(m.id)
  )
$function$;

CREATE OR REPLACE FUNCTION public.caller_is_titular(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.member_access_roles mar
    join public.access_roles ar on ar.id = mar.access_role_id and ar.key = 'titular'
    join public.members m on m.id = mar.member_id and m.archived_at is null and m.user_id = public.view_uid()
    where mar.organization_id = p_org and mar.revoked_at is null)
$function$;

CREATE OR REPLACE FUNCTION public.can_edit_member_photo(p_org uuid, p_member uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.members m where m.id = p_member and m.organization_id = p_org and m.user_id = public.view_uid() and m.archived_at is null)
      or public.has_permission(p_org, 'members.manage')
$function$;

CREATE OR REPLACE FUNCTION public.can_see_drive_folder(p_folder uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.drive_folders f
    join public.members m on m.organization_id = f.organization_id and m.user_id = public.view_uid() and m.archived_at is null
    where f.id = p_folder and f.is_active and (
      exists (select 1 from public.member_access_roles mar join public.access_roles ar on ar.id = mar.access_role_id
               where mar.member_id = m.id and mar.revoked_at is null and ar.key = 'professor')
      or exists (
        select 1 from public.drive_folder_access a where a.folder_id = f.id and (
          (a.access_role_id is not null and exists (
            select 1 from public.member_access_roles mar where mar.member_id = m.id and mar.revoked_at is null and mar.access_role_id = a.access_role_id))
          or (a.section_id is not null and exists (
            select 1 from public.member_artistic_links l join public.instruments i on i.id = l.instrument_id
             where l.member_id = m.id and l.ended_at is null and i.section_id = a.section_id))
          or (a.instrument_id is not null and exists (
            select 1 from public.member_artistic_links l where l.member_id = m.id and l.ended_at is null and l.instrument_id = a.instrument_id))))
    )
  )
$function$;

CREATE OR REPLACE FUNCTION public.current_member_id(p_org uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.id from public.members m
  where m.organization_id = p_org and m.user_id = public.view_uid() and m.archived_at is null
$function$;

CREATE OR REPLACE FUNCTION public.is_org_member(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.members m
    join public.organizations o on o.id = m.organization_id and o.is_active
    where m.organization_id = p_org and m.user_id = public.view_uid() and m.archived_at is null
  )
$function$;

CREATE OR REPLACE FUNCTION public.is_self(p_member uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.members m
    where m.id = p_member and m.user_id = public.view_uid() and m.archived_at is null
  )
$function$;

CREATE OR REPLACE FUNCTION public.my_member_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.id
    from public.members m
   where m.user_id = public.view_uid()
     and m.archived_at is null
$function$;

CREATE OR REPLACE FUNCTION public.my_orgs_with_scope(p_perm text, p_scope text DEFAULT 'org'::text)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.organization_id
    from public.members m
   where m.user_id = public.view_uid()
     and m.archived_at is null
     and coalesce(public.permission_scope_of(m.organization_id, p_perm)::text = p_scope, false)
$function$;

CREATE OR REPLACE FUNCTION public.my_submission_info()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select jsonb_build_object('status', s.status, 'message', case when f.review_enabled then f.review_message end)
                     from public.form_submissions s join public.forms f on f.id = s.form_id
                    where s.applicant_user_id = public.view_uid() order by s.submitted_at desc limit 1),
                  jsonb_build_object('status', 'none', 'message', null))
$function$;

CREATE OR REPLACE FUNCTION public.my_submission_status()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select s.status from public.form_submissions s where s.applicant_user_id = public.view_uid() order by s.submitted_at desc limit 1), 'none')
$function$;

CREATE OR REPLACE FUNCTION public.permission_scope_of(p_org uuid, p_perm text)
 RETURNS permission_scope
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select x.s from (
    select case when i.inactive then 'own'::public.permission_scope else rp.scope end as s
    from public.members m
    cross join lateral (select public.member_is_inactive(m.id) as inactive) i
    join public.member_access_roles mar on mar.member_id = m.id and mar.revoked_at is null
    join public.role_permissions rp on rp.access_role_id = mar.access_role_id
    where m.organization_id = p_org and m.user_id = public.view_uid() and m.archived_at is null
      and rp.permission_key = p_perm
      and (not i.inactive or p_perm in ('members.read', 'billing.read', 'attendance.read'))
  ) x
  order by x.s desc
  limit 1
$function$;

CREATE OR REPLACE FUNCTION public.shop_admin_actor(p_org uuid, OUT v_member uuid, OUT v_label text)
 RETURNS record
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.has_permission(p_org, 'shop.manage') then raise exception 'Você não tem permissão para gerenciar a loja.' using errcode = '42501'; end if;
  select m.id, coalesce(m.display_name, m.full_name) into v_member, v_label
    from public.members m where m.organization_id = p_org and m.user_id = public.view_uid() and m.archived_at is null limit 1;
end $function$;

CREATE OR REPLACE FUNCTION public.shop_my_contact(p_org uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'name', m.full_name, 'email', m.email,
    'phone', coalesce(nullif(regexp_replace(coalesce(m.phone, ''), '\D', '', 'g'), ''),
      (select regexp_replace(o.customer_phone, '^55', '') from public.shop_orders o where o.organization_id = p_org and o.user_id = public.view_uid() order by o.created_at desc limit 1)))
  from (select 1) x left join public.members m on m.organization_id = p_org and m.user_id = public.view_uid() and m.archived_at is null
$function$;

CREATE OR REPLACE FUNCTION public.shop_my_is_special(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select public.shop_is_special(p_org, public.view_uid()) $function$;

CREATE OR REPLACE FUNCTION public.shop_my_member_id(p_org uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.shop_active_member_id(p_org, public.view_uid())
$function$;
