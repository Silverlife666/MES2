do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
  raise exception 'Brak zgody na projekt firmowy';
 end if;
end $$;
begin;

create or replace function public.mes2_inbox_action(p_action text,p_id uuid default null)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if auth.uid() is null or not exists(select 1 from mes2.members where user_id=auth.uid() and active) then
  raise exception 'Brak sesji' using errcode='42501';
 end if;
 case p_action
  when 'read' then
   if p_id is null then raise exception 'Brak powiadomienia'; end if;
   update mes2.schedule_inbox set read_at=coalesce(read_at,now()) where id=p_id and recipient=auth.uid();
   delete from mes2.android_push_jobs where inbox_id=p_id and exists(select 1 from mes2.schedule_inbox where id=p_id and recipient=auth.uid());
   delete from mes2.push_jobs where inbox_id=p_id and exists(select 1 from mes2.schedule_inbox where id=p_id and recipient=auth.uid());
  when 'read_all' then
   update mes2.schedule_inbox set read_at=now() where recipient=auth.uid() and read_at is null;
   delete from mes2.android_push_jobs j using mes2.schedule_inbox i where i.id=j.inbox_id and i.recipient=auth.uid() and i.read_at is not null;
   delete from mes2.push_jobs j using mes2.schedule_inbox i where i.id=j.inbox_id and i.recipient=auth.uid() and i.read_at is not null;
  when 'delete' then
   if p_id is null then raise exception 'Brak powiadomienia'; end if;
   delete from mes2.schedule_inbox where id=p_id and recipient=auth.uid();
  when 'delete_read' then
   delete from mes2.schedule_inbox where recipient=auth.uid() and read_at is not null;
  else raise exception 'Nieznana operacja';
 end case;
end $$;
revoke all on function public.mes2_inbox_action(text,uuid) from public,anon;
grant execute on function public.mes2_inbox_action(text,uuid) to authenticated;

create or replace function public.mes2_inbox(p_read boolean default false) returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if auth.uid() is null or not exists(select 1 from mes2.members where user_id=auth.uid() and active) then
  raise exception 'Brak sesji' using errcode='42501';
 end if;
 if p_read then
  update mes2.schedule_inbox set read_at=coalesce(read_at,now()) where recipient=auth.uid() and read_at is null;
  delete from mes2.android_push_jobs j using mes2.schedule_inbox i where i.id=j.inbox_id and i.recipient=auth.uid() and i.read_at is not null;
  delete from mes2.push_jobs j using mes2.schedule_inbox i where i.id=j.inbox_id and i.recipient=auth.uid() and i.read_at is not null;
 end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from
  (select id,message,created_at,read_at from mes2.schedule_inbox where recipient=auth.uid() order by created_at desc limit 100) x),'[]');
end $$;
revoke all on function public.mes2_inbox(boolean) from public,anon;
grant execute on function public.mes2_inbox(boolean) to authenticated;

create or replace function mes2.notify_assignment_changes(p_previous jsonb,p_next jsonb,p_label text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 with changed as (
  select n.value item,o.value prior from jsonb_array_elements(coalesce(p_next,'[]'::jsonb)) n
  left join lateral (select x.value from jsonb_array_elements(coalesce(p_previous,'[]'::jsonb)) x
   where x.value->>'id'=n.value->>'id' limit 1) o on true
  where o.value is distinct from n.value
  union all
  select null::jsonb,p.value from jsonb_array_elements(coalesce(p_previous,'[]'::jsonb)) p
  where not exists(select 1 from jsonb_array_elements(coalesce(p_next,'[]'::jsonb)) n
   where n.value->>'id'=p.value->>'id')
 ), people as (
  select distinct lower(trim(who)) normalized,detail
  from changed c
  cross join lateral unnest(array[c.item->>'employee',c.prior->>'employee']) names(who)
  cross join lateral (select case when c.item is null
   then 'Usunięto: '||coalesce(c.prior->>'task','Zadanie')||' · '||coalesce(c.prior->>'date','')
   else 'Zmieniono lub dodano: '||coalesce(c.item->>'task','Zadanie')||' · '||coalesce(c.item->>'date','') end detail) d
  where who is not null and length(trim(who))>0
 ), unique_people as (
  select p.normalized,min(u.id::text)::uuid recipient
  from (select distinct normalized from people) p
  join auth.users u on lower(u.email::text)=p.normalized
   or lower(coalesce(u.raw_user_meta_data->>'full_name',''))=p.normalized
  join mes2.members m on m.user_id=u.id and m.active
  group by p.normalized having count(distinct u.id)=1
 ), grouped as (
  select u.recipient,string_agg(distinct p.detail,'; ' order by p.detail) details
  from people p join unique_people u using(normalized) group by u.recipient
 )
 insert into mes2.schedule_inbox(recipient,message)
 select recipient,p_label||': '||left(details,850) from grouped;
end $$;
revoke all on function mes2.notify_assignment_changes(jsonb,jsonb,text) from public,anon,authenticated;

create or replace function mes2.notify_office_schedule_changes() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if tg_op='UPDATE' and coalesce(old.payload->'assignments','[]'::jsonb)
   is not distinct from coalesce(new.payload->'assignments','[]'::jsonb) then return new; end if;
 perform mes2.notify_assignment_changes(case when tg_op='UPDATE' then old.payload->'assignments' else '[]'::jsonb end,
   new.payload->'assignments','Harmonogram biura');
 return new;
end $$;
drop trigger if exists office_schedule_notifications on mes2.office_schedule_state;
create trigger office_schedule_notifications after insert or update on mes2.office_schedule_state
for each row execute function mes2.notify_office_schedule_changes();
revoke all on function mes2.notify_office_schedule_changes() from public,anon,authenticated;

create or replace function mes2.notify_schedule_changes() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if tg_op='UPDATE' and coalesce(old.payload->'assignments','[]'::jsonb)
   is not distinct from coalesce(new.payload->'assignments','[]'::jsonb) then return new; end if;
 perform mes2.notify_assignment_changes(case when tg_op='UPDATE' then old.payload->'assignments' else '[]'::jsonb end,
   new.payload->'assignments','Plan produkcji');
 return new;
end $$;
drop trigger if exists schedule_notifications on mes2.schedule_state;
create trigger schedule_notifications after insert or update on mes2.schedule_state
for each row execute function mes2.notify_schedule_changes();
revoke all on function mes2.notify_schedule_changes() from public,anon,authenticated;

create or replace function public.mes2_android_push_claim() returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare result jsonb;
begin
 delete from mes2.android_push_jobs j using mes2.schedule_inbox i
  where i.id=j.inbox_id and (i.created_at<now()-interval '15 minutes' or j.attempts>=3);
 with candidates as (
  select j.id from mes2.android_push_jobs j
  join mes2.android_devices d on d.token=j.token
  join mes2.members m on m.user_id=d.user_id and m.active
  join mes2.schedule_inbox i on i.id=j.inbox_id and i.recipient=d.user_id
  where j.available_at<=now() and j.attempts<3 and i.created_at>=now()-interval '15 minutes' and i.read_at is null
  order by j.available_at limit 50 for update of j skip locked
 ), claimed as (
  update mes2.android_push_jobs j set attempts=attempts+1,available_at=now()+interval '2 minutes'
  from candidates c where j.id=c.id returning j.*
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'token',c.token,'inboxId',i.id,'message',i.message)),'[]')
 into result from claimed c join mes2.schedule_inbox i on i.id=c.inbox_id;
 return result;
end $$;

create or replace function public.mes2_push_claim() returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare result jsonb;
begin
 delete from mes2.push_jobs j using mes2.schedule_inbox i
  where i.id=j.inbox_id and (i.created_at<now()-interval '15 minutes' or j.attempts>=3);
 with jobs as (
  select j.id from mes2.push_jobs j join mes2.push_subscriptions s on s.id=j.subscription_id
  join mes2.members m on m.user_id=s.user_id and m.active
  join mes2.schedule_inbox i on i.id=j.inbox_id and i.recipient=s.user_id
  where j.available_at<=now() and j.attempts<3 and i.created_at>=now()-interval '15 minutes' and i.read_at is null
  order by j.available_at limit 50 for update of j skip locked
 ), claimed as (
  update mes2.push_jobs j set attempts=attempts+1,available_at=now()+interval '2 minutes'
  from jobs where j.id=jobs.id returning j.*
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'subscriptionId',s.id,'subscription',s.subscription,
   'inboxId',i.id,'message',i.message)),'[]')
 into result from claimed j join mes2.push_subscriptions s on s.id=j.subscription_id
 join mes2.schedule_inbox i on i.id=j.inbox_id;
 return result;
end $$;

revoke all on function public.mes2_android_push_claim(),public.mes2_push_claim() from public,anon,authenticated;
grant execute on function public.mes2_android_push_claim(),public.mes2_push_claim() to service_role;
notify pgrst,'reload schema';
commit;
