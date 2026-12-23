do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Brak zgody na projekt';end if;
end $$;
begin;
create table if not exists mes2.push_subscriptions(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 endpoint text not null unique, subscription jsonb not null, created_at timestamptz not null default now()
);
create table if not exists mes2.push_jobs(
 id uuid primary key default gen_random_uuid(), subscription_id uuid not null references mes2.push_subscriptions(id) on delete cascade,
 inbox_id uuid not null references mes2.schedule_inbox(id) on delete cascade,
 attempts integer not null default 0, available_at timestamptz not null default now(),
 unique(subscription_id,inbox_id)
);
alter table mes2.push_subscriptions enable row level security;
alter table mes2.push_jobs enable row level security;
revoke all on mes2.push_subscriptions,mes2.push_jobs from public,anon,authenticated;
create or replace function public.mes2_push_subscription(p_subscription jsonb,p_remove boolean default false) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare ep text:=p_subscription->>'endpoint';
begin
 if auth.uid() is null or not exists(select 1 from mes2.members where user_id=auth.uid() and active) then raise exception 'Brak sesji' using errcode='42501';end if;
 if ep is null or length(ep)>2048 or ep !~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/' then raise exception 'Nieprawidłowy adres powiadomień';end if;
 if p_remove then delete from mes2.push_subscriptions where endpoint=ep and user_id=auth.uid();return;end if;
 if length(coalesce(p_subscription->'keys'->>'p256dh','')) not between 20 and 200 or length(coalesce(p_subscription->'keys'->>'auth','')) not between 10 and 100 then raise exception 'Nieprawidłowe dane subskrypcji';end if;
 insert into mes2.push_subscriptions(user_id,endpoint,subscription) values(auth.uid(),ep,p_subscription)
 on conflict(endpoint) do update set user_id=excluded.user_id,subscription=excluded.subscription;
end $$;
create or replace function mes2.queue_schedule_push() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 insert into mes2.push_jobs(subscription_id,inbox_id)
 select id,new.id from mes2.push_subscriptions where user_id=new.recipient;
 return new;
end $$;
drop trigger if exists queue_schedule_push on mes2.schedule_inbox;
create trigger queue_schedule_push after insert on mes2.schedule_inbox for each row execute function mes2.queue_schedule_push();
create or replace function public.mes2_push_claim() returns jsonb
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare result jsonb;
begin
 with jobs as (
  select j.id from mes2.push_jobs j join mes2.push_subscriptions s on s.id=j.subscription_id
  join mes2.members m on m.user_id=s.user_id and m.active
  where j.available_at<=now() and j.attempts<5 order by j.available_at limit 50 for update of j skip locked
 ), claimed as (
  update mes2.push_jobs j set attempts=attempts+1,available_at=now()+interval '5 minutes'
  from jobs where j.id=jobs.id returning j.*
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'subscriptionId',s.id,'subscription',s.subscription,'message',i.message)),'[]')
 into result from claimed j join mes2.push_subscriptions s on s.id=j.subscription_id join mes2.schedule_inbox i on i.id=j.inbox_id;
 return result;
end $$;
create or replace function public.mes2_push_finish(p_id uuid,p_result text) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if p_result='gone' then delete from mes2.push_subscriptions where id=(select subscription_id from mes2.push_jobs where id=p_id);
 elsif p_result='sent' then delete from mes2.push_jobs where id=p_id;
 end if;
end $$;
revoke all on function public.mes2_push_subscription(jsonb,boolean),public.mes2_push_claim(),public.mes2_push_finish(uuid,text),mes2.queue_schedule_push() from public,anon,authenticated;
grant execute on function public.mes2_push_subscription(jsonb,boolean) to authenticated;
grant execute on function public.mes2_push_claim(),public.mes2_push_finish(uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
