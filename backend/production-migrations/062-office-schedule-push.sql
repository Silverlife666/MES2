do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
  raise exception 'Brak zgody na projekt firmowy';
 end if;
end $$;
begin;
create or replace function mes2.notify_office_schedule_changes() returns trigger
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare a jsonb; old_a jsonb; who text; recipient uuid;
 previous jsonb:='[]'::jsonb; next_items jsonb;
begin
 if tg_op='UPDATE' and coalesce(old.payload->'assignments','[]'::jsonb)
   is not distinct from coalesce(new.payload->'assignments','[]'::jsonb) then
  return new;
 end if;
 if tg_op='UPDATE' then previous:=coalesce(old.payload->'assignments','[]'::jsonb); end if;
 next_items:=coalesce(new.payload->'assignments','[]'::jsonb);

 for a in select value from jsonb_array_elements(next_items) loop
  old_a:=null;
  select value into old_a from jsonb_array_elements(previous)
   where value->>'id'=a->>'id' limit 1;
  if old_a is not distinct from a then continue; end if;
  for who in
   select distinct v from unnest(array[a->>'employee',old_a->>'employee']) v
   where v is not null and length(trim(v))>0
  loop
   select min(u.id::text)::uuid into recipient
   from auth.users u join mes2.members m on m.user_id=u.id and m.active
   where lower(u.email::text)=lower(who)
      or lower(coalesce(u.raw_user_meta_data->>'full_name',''))=lower(who)
   having count(*)=1;
   if recipient is not null then
    insert into mes2.schedule_inbox(recipient,message)
    values(recipient,'Zmieniono przypisanie: '||coalesce(a->>'task','Zadanie')||' · '||coalesce(a->>'date',''));
   end if;
  end loop;
 end loop;

 for a in select value from jsonb_array_elements(previous) loop
  if exists(select 1 from jsonb_array_elements(next_items) x where x->>'id'=a->>'id') then continue; end if;
  who:=a->>'employee';
  if who is null or length(trim(who))=0 then continue; end if;
  select min(u.id::text)::uuid into recipient
  from auth.users u join mes2.members m on m.user_id=u.id and m.active
  where lower(u.email::text)=lower(who)
     or lower(coalesce(u.raw_user_meta_data->>'full_name',''))=lower(who)
  having count(*)=1;
  if recipient is not null then
   insert into mes2.schedule_inbox(recipient,message)
   values(recipient,'Usunięto przypisanie: '||coalesce(a->>'task','Zadanie')||' · '||coalesce(a->>'date',''));
  end if;
 end loop;
 return new;
end $$;
drop trigger if exists office_schedule_notifications on mes2.office_schedule_state;
create trigger office_schedule_notifications
after insert or update on mes2.office_schedule_state
for each row execute function mes2.notify_office_schedule_changes();
revoke all on function mes2.notify_office_schedule_changes() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
