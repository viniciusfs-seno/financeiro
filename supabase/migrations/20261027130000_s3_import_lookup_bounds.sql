-- S3: resolve the unique journal header before space/date/integrity predicates.
-- With small/stale cardinalities a cached plan otherwise rescans a space for
-- each posting, invoking the effectiveness guard before the ID join matches.
-- No financial predicate, candidate limit, signature, privilege or timeout changes.
do $$
declare f record;
begin
 select * into f from pg_catalog.pg_proc where oid='private.import_candidates(uuid,uuid,jsonb)'::regprocedure;
 if pg_catalog.md5(btrim(replace(f.prosrc,E'\r\n',E'\n'),E' \t\n\r'))<>'65a4fe8f6052f8a433d9a0f971440490'
  or f.prosecdef or f.provolatile<>'s' or f.proconfig is distinct from array['search_path=""']::text[]
  or f.prolang<>(select oid from pg_catalog.pg_language where lanname='sql') or f.prorettype<>'jsonb'::regtype
  or f.proisstrict or f.proleakproof or f.proparallel<>'u' or f.prokind<>'f'
  or pg_catalog.has_function_privilege('anon',f.oid,'execute')
  or pg_catalog.has_function_privilege('authenticated',f.oid,'execute') then
  raise exception 'Contrato de candidatos S3 mudou; revisar otimização antes de aplicar';
 end if;
 select * into f from pg_catalog.pg_proc where oid='private.guard_classification()'::regprocedure;
 if pg_catalog.md5(btrim(replace(f.prosrc,E'\r\n',E'\n'),E' \t\n\r'))<>'a806e06e59ac62bd7b43429cf7ccb783'
  or not f.prosecdef or f.provolatile<>'v' or f.proconfig is distinct from array['search_path=""']::text[]
  or f.prolang<>(select oid from pg_catalog.pg_language where lanname='plpgsql') or f.prorettype<>'trigger'::regtype
  or f.proisstrict or f.proleakproof or f.proparallel<>'u' or f.prokind<>'f'
  or pg_catalog.has_function_privilege('anon',f.oid,'execute')
  or pg_catalog.has_function_privilege('authenticated',f.oid,'execute') then
  raise exception 'Contrato da classificação S1 mudou; revisar otimização antes de aplicar';
 end if;
end $$;

create or replace function private.import_candidates(p_space uuid,p_account uuid,p_rows jsonb) returns jsonb
language sql stable set search_path='' as $$
 with candidates as materialized (
  select matched.* from (
   select e.id,e.effective_on,e.kind,e.description,l.id line_id,l.amount_minor
   from public.journal_lines l
   join lateral (
    select e.id,e.space_id,e.effective_on,e.kind,e.description
    from public.journal_entries e where e.id=l.entry_id offset 0
   ) e on e.space_id=l.space_id
   where l.space_id=p_space and l.account_id=p_account
   and exists(select 1 from jsonb_array_elements(p_rows) r where r->>'date' is not null and e.effective_on between (r->>'date')::date-3 and (r->>'date')::date+3
    and l.amount_minor=(r->>'amount_minor')::bigint)
   offset 0
  ) matched where private.import_entry_effective(p_space,matched.id) limit 1001
 )
 select coalesce(jsonb_agg(jsonb_build_object('entry_id',e.id,'line_id',e.line_id,'date',e.effective_on,'amount_minor',e.amount_minor::text,
  'kind',e.kind,'description',e.description,'category_revision',coalesce((select max(ce.revision)::text from public.line_category_events ce
    where ce.space_id=p_space and ce.line_id in(select id from public.journal_lines where entry_id=e.id)),'0'),
  'claimed',exists(select 1 from public.import_claims c where c.space_id=p_space and c.line_id=e.line_id and c.active)) order by e.id),'[]'::jsonb) from candidates e;
$$;

create or replace function private.guard_classification() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_kind text; v_entry uuid; v_revision bigint; v_category uuid; c public.categories;
begin
  select e.kind,e.id into v_kind,v_entry from public.journal_lines l
    join lateral (
      select e.kind,e.id,e.space_id from public.journal_entries e where e.id=l.entry_id offset 0
    ) e on e.space_id=l.space_id
    join public.accounts a on a.space_id=l.space_id and a.id=l.account_id
    join public.financial_spaces s on s.id=l.space_id and s.owner_user_id=new.created_by
    where l.space_id=new.space_id and l.id=new.line_id and e.kind in ('income','expense') and a.kind=e.kind;
  if v_entry is null or (select count(*) from public.journal_lines l join public.accounts a
    on a.space_id=l.space_id and a.id=l.account_id where l.entry_id=v_entry and a.kind=v_kind)<>1 then
    raise exception 'Classificação não aplicável' using errcode='23514',detail='NOT_APPLICABLE';
  end if;
  -- Same category -> line ordering used by the RPC, including privileged INSERTs.
  if new.category_id is not null then
    select * into c from public.categories where space_id=new.space_id and id=new.category_id for share;
    if not found or c.kind<>v_kind or c.archived_at is not null then
      raise exception 'Categoria indisponível' using errcode='23514',detail='RESOURCE_NOT_AVAILABLE';
    end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('financeiro:s1c:line:'||new.line_id::text,0));
  select revision,category_id into v_revision,v_category from public.line_category_events
    where space_id=new.space_id and line_id=new.line_id order by revision desc limit 1;
  v_revision:=coalesce(v_revision,0);
  if new.revision<>v_revision+1 or (new.source='initial' and v_revision<>0)
    or (new.source='reclassify' and new.category_id is not distinct from v_category) then
    raise exception 'Sequência de classificação inválida' using errcode='23514',detail='OPERATION_INTEGRITY_ERROR';
  end if;
  return new;
end;
$$;
