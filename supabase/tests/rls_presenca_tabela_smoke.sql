-- Teste: tabela de presença (migrations 20261201000001 e 20261201000002). Esperado: erro "TESTES_OK_ROLLBACK".
-- Professor/Monitor vê a presença de todos (inclusive fora do grupo); só a Direção marca data que não conta;
-- data que não conta sai dos relatórios; aula que ainda não terminou não entra na tabela; integrante não abre a tabela.
begin;

do $$
declare
  org_a uuid; cyc uuid; ct uuid; atype uuid; act_old uuid; act_off uuid; act_future uuid; sec_sopro uuid; sec_perc uuid; i_tromp uuid; i_surdo uuid;
  st_pres uuid; st_aus uuid; g jsonb; n int;
  u_dir uuid := gen_random_uuid(); u_prof uuid := gen_random_uuid(); u_int uuid := gen_random_uuid();
  m_dir uuid; m_prof uuid; m_int uuid; m_tromp uuid; m_surdo uuid;
begin
  insert into public.organizations (name, short_name, slug) values ('Org A', 'A', 'pt-a') returning id into org_a;
  perform public.seed_org_defaults(org_a); perform public.seed_org_cycle_defaults(org_a); perform public.seed_org_events_defaults(org_a);

  if (select rp.scope::text from public.role_permissions rp join public.access_roles ar on ar.id = rp.access_role_id
       where ar.organization_id = org_a and ar.key = 'professor' and rp.permission_key = 'attendance.read') <> 'org' then
    raise exception 'FALHOU: seed não deu attendance.read org ao Professor/Monitor';
  end if;

  insert into auth.users (id, email) values (u_dir,'d@pt.local'),(u_prof,'p@pt.local'),(u_int,'i@pt.local');
  insert into public.members (organization_id, user_id, full_name) values (org_a,u_dir,'Dir') returning id into m_dir;
  insert into public.members (organization_id, user_id, full_name) values (org_a,u_prof,'Prof') returning id into m_prof;
  insert into public.members (organization_id, user_id, full_name) values (org_a,u_int,'Int') returning id into m_int;
  insert into public.members (organization_id, full_name) values (org_a,'Aluno trompete') returning id into m_tromp;
  insert into public.members (organization_id, full_name) values (org_a,'Aluno surdo') returning id into m_surdo;
  insert into public.member_access_roles (organization_id, member_id, access_role_id)
    select org_a, m_dir, id from public.access_roles where organization_id = org_a and key = 'direcao';
  insert into public.member_access_roles (organization_id, member_id, access_role_id)
    select org_a, m_prof, id from public.access_roles where organization_id = org_a and key = 'professor';

  insert into public.sections (organization_id, name) values (org_a, 'Sopro') returning id into sec_sopro;
  insert into public.sections (organization_id, name) values (org_a, 'Percussão') returning id into sec_perc;
  insert into public.instruments (organization_id, section_id, name) values (org_a, sec_sopro, 'Trompete') returning id into i_tromp;
  insert into public.instruments (organization_id, section_id, name) values (org_a, sec_perc, 'Surdo') returning id into i_surdo;
  select id into ct from public.cycle_types where organization_id = org_a and key = 'carnaval';
  insert into public.cycles (organization_id, cycle_type_id, name, starts_on, ends_on, is_current)
    values (org_a, ct, 'Carnaval', current_date - 60, current_date + 120, true) returning id into cyc;
  insert into public.member_artistic_links (organization_id, member_id, instrument_id) values (org_a, m_tromp, i_tromp), (org_a, m_surdo, i_surdo);
  insert into public.staff_assignments (organization_id, member_id, staff_kind, instrument_id, cycle_id) values (org_a, m_prof, 'professor', i_tromp, cyc);

  insert into public.fee_categories (organization_id, name) values (org_a, 'Aluno teste');
  insert into public.cycle_fee_assignments (organization_id, member_id, cycle_id, fee_category_id)
    select org_a, m_surdo, cyc, id from public.fee_categories where organization_id = org_a and name = 'Aluno teste';
  select id into atype from public.activity_types where organization_id = org_a and name = 'Ensaio';
  insert into public.activities (organization_id, activity_type_id, title, activity_date, start_time, end_time, cycle_id)
    values (org_a, atype, 'Aula 1', current_date - 14, '19:00', '21:00', cyc) returning id into act_old;
  insert into public.activities (organization_id, activity_type_id, title, activity_date, start_time, end_time, cycle_id)
    values (org_a, atype, 'Aula 2', current_date - 7, '19:00', '21:00', cyc) returning id into act_off;
  insert into public.activities (organization_id, activity_type_id, title, activity_date, start_time, end_time, cycle_id)
    values (org_a, atype, 'Aula 3', current_date + 7, '19:00', '21:00', cyc) returning id into act_future;
  select id into st_pres from public.attendance_statuses where organization_id = org_a and key = 'present';
  select id into st_aus from public.attendance_statuses where organization_id = org_a and key = 'absent';
  insert into public.event_attendance (organization_id, activity_id, member_id, status_id) values
    (org_a, act_old, m_tromp, st_pres), (org_a, act_old, m_surdo, st_pres),
    (org_a, act_off, m_tromp, st_aus), (org_a, act_off, m_surdo, st_aus),
    (org_a, act_future, m_surdo, st_pres);

  -- ── Professor/Monitor: vê todos, inclusive o aluno de surdo (fora do grupo); aula futura fica de fora ──
  perform set_config('request.jwt.claims', json_build_object('sub', u_prof, 'role','authenticated')::text, true);
  set local role authenticated;
  g := public.attendance_grid(org_a, current_date - 60, current_date + 120);
  if jsonb_array_length(g->'members') <> 2 then raise exception 'FALHOU: professor deveria ver 2 alunos, viu %', jsonb_array_length(g->'members'); end if;
  if jsonb_array_length(g->'activities') <> 2 then raise exception 'FALHOU: aula futura entrou na tabela (%)', jsonb_array_length(g->'activities'); end if;
  if jsonb_array_length(g->'records') <> 4 then raise exception 'FALHOU: registros da tabela: %', jsonb_array_length(g->'records'); end if;
  -- chamada: categorias de todos (o aluno de surdo está fora do grupo)
  select count(distinct x.member_id) into n from public.attendance_class_members(org_a, cyc) x;
  if n <> 1 then raise exception 'FALHOU: chamada do professor não vê as categorias de todos (%)', n; end if;
  select count(*) into n from public.event_attendance where activity_id = act_old;
  if n <> 2 then raise exception 'FALHOU: RLS escondeu presença fora do grupo do professor (%)', n; end if;
  begin perform public.set_activity_counts(act_off, false);
    raise exception 'FALHOU: professor marcou data que não conta' using errcode = 'XX999'; exception when insufficient_privilege then null; end;
  begin update public.activities set counts_in_report = false where id = act_off;
    if found then raise exception 'FALHOU: professor mudou counts_in_report direto' using errcode = 'XX999'; end if;
    exception when insufficient_privilege then null; end;
  reset role;

  -- ── Direção: marca "não conta"; relatório deixa a data de fora; a tabela continua mostrando, marcada ──
  perform set_config('request.jwt.claims', json_build_object('sub', u_dir, 'role','authenticated')::text, true);
  set local role authenticated;
  perform public.set_activity_counts(act_off, false);
  select coalesce(sum(r.records), 0) into n from public.attendance_report_f(org_a, current_date - 60, current_date + 120, 'member', null, null, null) r;
  if n <> 3 then raise exception 'FALHOU: relatório deveria ter 3 registros (2 da aula 1 + 1 futura), tem %', n; end if;
  g := public.attendance_grid(org_a, current_date - 60, current_date + 120);
  if not exists (select 1 from jsonb_array_elements(g->'activities') x where (x->>'id')::uuid = act_off and (x->>'counts')::boolean = false) then
    raise exception 'FALHOU: tabela não mostra a data que não conta';
  end if;
  reset role;

  -- ── Integrante: não abre a tabela ──
  perform set_config('request.jwt.claims', json_build_object('sub', u_int, 'role','authenticated')::text, true);
  set local role authenticated;
  begin perform public.attendance_grid(org_a, current_date - 60, current_date + 120);
    raise exception 'FALHOU: integrante abriu a tabela' using errcode = 'XX999'; exception when insufficient_privilege then null; end;
  begin perform public.attendance_class_members(org_a, cyc);
    raise exception 'FALHOU: integrante leu as categorias da chamada' using errcode = 'XX999'; exception when insufficient_privilege then null; end;
  begin perform public.set_activity_counts(act_off, true);
    raise exception 'FALHOU: integrante marcou data' using errcode = 'XX999'; exception when insufficient_privilege then null; end;
  reset role;

  raise exception 'TESTES_OK_ROLLBACK';
end $$;

rollback;
