-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
begin;
do $$ begin if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;end $$;
create table if not exists mes2.schedule_inbox(
 id uuid primary key default gen_random_uuid(),recipient uuid not null references auth.users(id) on delete cascade,
 message text not null,created_at timestamptz not null default now(),read_at timestamptz
);
alter table mes2.schedule_inbox enable row level security;
revoke all on mes2.schedule_inbox from public,anon,authenticated;
create or replace function mes2.notify_schedule_changes() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare a jsonb; old_a jsonb; who text; recipient uuid; previous jsonb:='[]'; next_items jsonb;
begin
 if tg_op='UPDATE' then previous:=coalesce(old.payload->'assignments','[]');end if;
 next_items:=coalesce(new.payload->'assignments','[]');
 for a in select value from jsonb_array_elements(next_items) loop
 select value into old_a from jsonb_array_elements(previous) where value->>'id'=a->>'id' limit 1;
 if old_a is not distinct from a then continue;end if;
 foreach who in array array(select distinct v from unnest(array[a->>'employee',old_a->>'employee']) v where v is not null) loop
 select min(u.id::text)::uuid into recipient from auth.users u join mes2.members m on m.user_id=u.id and m.active
 where lower(u.email::text)=lower(who) or lower(coalesce(u.raw_user_meta_data->>'full_name',''))=lower(who);
 if recipient is not null and (select count(*) from auth.users u join mes2.members m on m.user_id=u.id and m.active where lower(u.email::text)=lower(who) or lower(coalesce(u.raw_user_meta_data->>'full_name',''))=lower(who))=1 then
 insert into mes2.schedule_inbox(recipient,message) values(recipient,'Zmieniono przypisanie: '||coalesce(a->>'task','Zadanie')||' · '||coalesce(a->>'date',''));
 end if;
 end loop;
 end loop;
 for a in select value from jsonb_array_elements(previous) loop
 if exists(select 1 from jsonb_array_elements(next_items) x where x->>'id'=a->>'id') then continue;end if;
 who:=a->>'employee';
 select min(u.id::text)::uuid into recipient from auth.users u join mes2.members m on m.user_id=u.id and m.active where lower(u.email::text)=lower(who) or lower(coalesce(u.raw_user_meta_data->>'full_name',''))=lower(who) having count(*)=1;
 if recipient is not null then insert into mes2.schedule_inbox(recipient,message) values(recipient,'Usunięto przypisanie: '||coalesce(a->>'task','Zadanie')||' · '||coalesce(a->>'date',''));end if;
 end loop;
 return new;
end $$;
drop trigger if exists schedule_notifications on mes2.schedule_state;
create trigger schedule_notifications after insert or update on mes2.schedule_state for each row execute function mes2.notify_schedule_changes();
revoke all on function mes2.notify_schedule_changes() from public,anon,authenticated;
create or replace function public.mes2_inbox(p_read boolean default false) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if auth.uid() is null or not exists(select 1 from mes2.members where user_id=auth.uid() and active) then raise exception 'Brak sesji' using errcode='42501';end if;
 if p_read then update mes2.schedule_inbox set read_at=now() where recipient=auth.uid() and read_at is null;end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select id,message,created_at,read_at from mes2.schedule_inbox where recipient=auth.uid() order by created_at desc limit 100) x),'[]');
end $$;
revoke all on function public.mes2_inbox(boolean) from public,anon;
grant execute on function public.mes2_inbox(boolean) to authenticated;
notify pgrst,'reload schema';
commit;
