-- MES2: wyłącznie odizolowana baza testowa.
begin;
create or replace function public.mes2_test_delete_entry_balanced(p_id uuid,p_reason text,p_balance boolean default false)
returns void language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare r mes2_test.bobina_entries%rowtype; remaining_total bigint;
begin
 if not mes2_test.has_permission('bobina.entry.delete') then raise exception 'Brak uprawnień' using errcode='42501'; end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Podaj powód usunięcia'; end if;
 select * into r from mes2_test.bobina_entries where id=p_id;
 if not found then raise exception 'Nie znaleziono wpisu'; end if;
 perform pg_advisory_xact_lock(hashtextextended(r.order_id::text,73459));
 select * into r from mes2_test.bobina_entries where id=p_id for update;
 if not found then raise exception 'Nie znaleziono wpisu'; end if;
 select coalesce(sum(produced),0)+coalesce((select sum(delta) from mes2_test.bobina_corrections where order_id=r.order_id),0)
 into remaining_total from mes2_test.bobina_entries where order_id=r.order_id and id<>p_id;
 if remaining_total<0 then
  if p_balance is distinct from true then raise exception 'Istniejące korekty spowodowałyby ujemny stan. Zaznacz rozliczenie korekt lub zmień korekty zlecenia.'; end if;
  if not mes2_test.has_permission('bobina.correct') then raise exception 'Rozliczenie wymaga uprawnienia do korekt' using errcode='42501'; end if;
  if -remaining_total>2147483647 then raise exception 'Przekroczony limit korekty'; end if;
  insert into mes2_test.bobina_corrections(order_id,delta,reason,created_by)
  values(r.order_id,(-remaining_total)::integer,left('Rozliczenie przy usunięciu wpisu '||p_id::text||': '||trim(p_reason),500),auth.uid());
 end if;
 perform public.mes2_test_delete_entry(p_id,p_reason);
end $$;
revoke all on function public.mes2_test_delete_entry_balanced(uuid,text,boolean) from public,anon;
grant execute on function public.mes2_test_delete_entry_balanced(uuid,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;