-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie dla odizolowanego projektu tjzbworbytwxmrkbhoee.
-- Udostępnia audyt tylko administratorom przez RPC, bez bezpośredniego SELECT z tabel.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

create or replace function public.mes2_admin_audit_log()
returns table(
  id text,
  created_at timestamptz,
  actor uuid,
  action text,
  subject text,
  reason text,
  before_data jsonb,
  after_data jsonb
)
language plpgsql
security definer
set search_path=pg_catalog,mes2
as $$
begin
  if not mes2.has_role(array['admin']) then
    raise exception 'Brak uprawnień' using errcode='42501';
  end if;
  return query
    with events as (
      select 'member:'||a.id::text as id,a.created_at,a.actor,
        'Zmiana uprawnień'::text as action,a.target::text as subject,
        ('Rola '||coalesce(a.old_role,'—')||' → '||coalesce(a.new_role,'—')||'; konto '||
          case when a.old_active then 'aktywne' else 'zablokowane' end||' → '||
          case when a.new_active then 'aktywne' else 'zablokowane' end)::text as reason,
        jsonb_build_object('role',a.old_role,'active',a.old_active) as before_data,
        jsonb_build_object('role',a.new_role,'active',a.new_active) as after_data
      from mes2.access_audit a
      union all
      select 'entry:'||a.id::text,a.created_at,a.actor,
        ('Wpis: '||a.action)::text,a.entry_id::text,a.reason,a.before_data,a.after_data
      from mes2.entry_audit a
      union all
      select 'order:'||a.id::text,a.created_at,a.actor,
        'Zmiana zlecenia'::text,a.order_id::text,a.reason,a.before_data,a.after_data
      from mes2.order_audit a
    )
    select e.id,e.created_at,e.actor,e.action,e.subject,e.reason,e.before_data,e.after_data
    from events e order by e.created_at desc limit 500;
end $$;
revoke all on function public.mes2_admin_audit_log() from public,anon;
grant execute on function public.mes2_admin_audit_log() to authenticated;
notify pgrst,'reload schema';
commit;
