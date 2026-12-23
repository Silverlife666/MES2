-- Uruchamiaj wyłącznie w transakcji: wpisy testowe są wycofywane przed wyjściem.
begin;
do $$
declare recipient_email text; recipient_id uuid; notification_id uuid; inserted integer; token_value text:='smoke-push-token-'||gen_random_uuid()::text;
begin
 select u.email::text,u.id into recipient_email,recipient_id
 from auth.users u join mes2.members m on m.user_id=u.id and m.active
 order by u.created_at limit 1;
 if recipient_email is null then raise exception 'Brak aktywnego konta do testu'; end if;
 perform mes2.notify_assignment_changes('[]'::jsonb,
   jsonb_build_array(
    jsonb_build_object('id','smoke-1','employee',recipient_email,'task','Smoke test A','date','2099-01-01'),
    jsonb_build_object('id','smoke-2','employee',recipient_email,'task','Smoke test B','date','2099-01-01')
   ),'SMOKE-INBOX-GROUPING');
 select count(*) into inserted from mes2.schedule_inbox where message like 'SMOKE-INBOX-GROUPING:%';
 if inserted <> 1 then raise exception 'Oczekiwano 1 zbiorczego powiadomienia, zapisano %', inserted; end if;
 insert into mes2.android_devices(token,user_id) values(token_value,recipient_id) on conflict(token) do nothing;
 insert into mes2.schedule_inbox(recipient,message) values(recipient_id,'SMOKE-PUSH-CANCEL') returning id into notification_id;
 if not exists(select 1 from mes2.android_push_jobs j where j.inbox_id=notification_id) then
  raise exception 'Nie utworzono testowej kolejki Android';
 end if;
 perform set_config('request.jwt.claim.sub',recipient_id::text,true);
 perform public.mes2_inbox_action('read',notification_id);
 if exists(select 1 from mes2.android_push_jobs j where j.inbox_id=notification_id) then
  raise exception 'Oznaczenie jako przeczytane nie anulowało push';
 end if;
end $$;
rollback;
