-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie emburn-mes2-test. Nie stosować na produkcji.
begin;
do $$ begin if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak flagi izolacji'; end if; end $$;
create table mes2.entry_audit (
 id bigint generated always as identity primary key,
 actor uuid not null references auth.users(id),
 entry_id uuid not null,
 action text not null check(action in ('update','delete')),
 reason text not null check(length(trim(reason)) between 1 and 500),
 before_data jsonb not null,
 after_data jsonb,
 created_at timestamptz not null default now()
);
alter table mes2.entry_audit enable row level security;
revoke all on mes2.entry_audit from public,anon,authenticated;
create function public.mes2_update_entry(p_id uuid,p_produced integer,p_waste integer,p_done boolean,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare old_row mes2.bobina_entries%rowtype; expected integer; already integer; unfinished integer; next_done boolean; next_waste integer; next_remaining numeric; before_data jsonb; remaining_total bigint;
begin
 if not mes2.has_role(array['owner','admin']) then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 or p_produced is null or p_produced<0 or p_waste is null or p_waste<0 or p_done is null then raise exception 'Nieprawidłowe dane korekty wpisu';end if;
 select * into old_row from mes2.bobina_entries where id=p_id for update;
 if not found then raise exception 'Nie znaleziono wpisu';end if;
 before_data:=to_jsonb(old_row);
 if old_row.capacity<=0 or old_row.roll_length<=0 then raise exception 'Wpis nie ma prawidłowych danych bobiny';end if;
 if exists(select 1 from mes2.bobina_entries e where e.order_id=old_row.order_id and e.bobbin=old_row.bobbin and (e.created_at,e.id)>(old_row.created_at,old_row.id)) then raise exception 'Można poprawiać tylko ostatni wpis danej bobiny';end if;
 perform pg_advisory_xact_lock(hashtextextended(old_row.order_id::text,73459));
 expected:=floor(old_row.capacity/old_row.roll_length);
 select coalesce(sum(e.produced),0)::integer into already from mes2.bobina_entries e where e.order_id=old_row.order_id and e.bobbin=old_row.bobbin and e.id<>old_row.id;
 if already+p_produced>expected then raise exception 'Produkcja przekracza pojemność bobiny';end if;
 unfinished:=greatest(expected-already-p_produced,0);next_done:=p_done or unfinished=0;
 if next_done then if p_waste>unfinished then raise exception 'Odpad przekracza pozostałą pojemność bobiny';end if;next_waste:=case when p_waste=0 then unfinished else p_waste end;next_remaining:=0;else next_waste:=0;next_remaining:=unfinished*old_row.roll_length;end if;
 select coalesce(sum(produced),0)-old_row.produced+p_produced+coalesce((select sum(delta) from mes2.bobina_corrections where order_id=old_row.order_id),0) into remaining_total from mes2.bobina_entries where order_id=old_row.order_id;
 if remaining_total<0 then raise exception 'Korekta spowodowałaby ujemny stan zlecenia';end if;
 update mes2.bobina_entries set produced=p_produced,waste=next_waste,done=next_done,remaining=next_remaining where id=p_id returning * into old_row;
 insert into mes2.entry_audit(actor,entry_id,action,reason,before_data,after_data)
 values(auth.uid(),p_id,'update',trim(p_reason),before_data,to_jsonb(old_row));
end $$;
create function public.mes2_delete_entry(p_id uuid,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare old_row mes2.bobina_entries%rowtype; remaining_total bigint;
begin
 if not mes2.has_role(array['owner','admin']) then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Podaj powód usunięcia wpisu';end if;
 select * into old_row from mes2.bobina_entries where id=p_id for update;
 if not found then raise exception 'Nie znaleziono wpisu';end if;
 if exists(select 1 from mes2.bobina_entries e where e.order_id=old_row.order_id and e.bobbin=old_row.bobbin and (e.created_at,e.id)>(old_row.created_at,old_row.id)) then raise exception 'Można usuwać tylko ostatni wpis danej bobiny';end if;
 perform pg_advisory_xact_lock(hashtextextended(old_row.order_id::text,73459));
 select coalesce(sum(produced),0)+coalesce((select sum(delta) from mes2.bobina_corrections where order_id=old_row.order_id),0) into remaining_total from mes2.bobina_entries where order_id=old_row.order_id and id<>p_id;
 if remaining_total<0 then raise exception 'Usunięcie spowodowałoby ujemny stan zlecenia';end if;
 insert into mes2.entry_audit(actor,entry_id,action,reason,before_data,after_data) values(auth.uid(),p_id,'delete',trim(p_reason),to_jsonb(old_row),null);
 delete from mes2.bobina_entries where id=p_id;
end $$;
revoke all on function public.mes2_update_entry(uuid,integer,integer,boolean,text),public.mes2_delete_entry(uuid,text) from public,anon;
grant execute on function public.mes2_update_entry(uuid,integer,integer,boolean,text),public.mes2_delete_entry(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
