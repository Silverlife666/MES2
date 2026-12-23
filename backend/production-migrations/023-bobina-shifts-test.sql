-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie odizolowana baza testowa MES2.
begin;
alter table mes2.bobina_shifts add column if not exists confirmed boolean not null default false;
create table if not exists mes2.shift_audit(id uuid primary key default gen_random_uuid(),actor uuid not null,shift_id uuid not null,before_data jsonb,after_data jsonb not null,created_at timestamptz not null default now());
alter table mes2.shift_audit enable row level security;
revoke all on mes2.shift_audit from public,anon,authenticated;
create or replace function public.mes2_save_shift(p_day date,p_shift smallint,p_machine text,p_hours numeric,p_confirmed boolean)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare r mes2.bobina_shifts%rowtype; newrow mes2.bobina_shifts%rowtype; privileged boolean;
begin
 if not mes2.has_permission('bobina.shift.add') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_day is null or p_day>current_date or p_shift not between 1 and 3 or p_hours is null or p_hours<=0 or p_hours>24 or length(trim(coalesce(p_machine,''))) not between 1 and 100 then raise exception 'Nieprawidłowe dane zmiany';end if;
 privileged:=mes2.has_permission('bobina.shift.read_all');
 if not privileged and (((p_day+case p_shift when 1 then interval '14 hours' when 2 then interval '22 hours' else interval '30 hours' end) at time zone 'Europe/Warsaw')+interval '24 hours'<now() or coalesce(p_confirmed,false)) then raise exception 'Minął termin edycji lub brak uprawnień';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_day::text||':'||p_shift::text||':'||trim(p_machine),73460));
 select * into r from mes2.bobina_shifts where day=p_day and shift=p_shift and machine=trim(p_machine)
  and (privileged or employee_id=auth.uid()) order by created_at desc,id desc limit 1 for update;
 if found then
  update mes2.bobina_shifts set hours=p_hours,confirmed=coalesce(p_confirmed,false) where id=r.id returning * into newrow;
 else
  insert into mes2.bobina_shifts(employee_id,day,shift,machine,hours,confirmed)
  values(auth.uid(),p_day,p_shift,trim(p_machine),p_hours,coalesce(p_confirmed,false)) returning * into newrow;
 end if;
 insert into mes2.shift_audit(actor,shift_id,before_data,after_data) values(auth.uid(),newrow.id,case when r.id is null then null else to_jsonb(r) end,to_jsonb(newrow));
end $$;
revoke all on function public.mes2_save_shift(date,smallint,text,numeric,boolean) from public,anon;
grant execute on function public.mes2_save_shift(date,smallint,text,numeric,boolean) to authenticated;
notify pgrst,'reload schema';
commit;