-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Wyłącznie odizolowany projekt testowy MES2.
begin;
create or replace function mes2.refresh_bobina_history(p_order uuid,p_bobbin text,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare r record; total bigint:=0; next_remaining numeric;
begin
 if coalesce(p_bobbin,'')='' then return; end if;
 for r in select * from mes2.bobina_entries where order_id=p_order and bobbin=p_bobbin order by created_at,id for update loop
  total:=total+r.produced;
  if r.capacity>0 and r.roll_length>0 then
   next_remaining:=case when r.done then 0 else greatest(floor(r.capacity/r.roll_length)-total,0)*r.roll_length end;
   if r.remaining is distinct from next_remaining then
    update mes2.bobina_entries set remaining=next_remaining where id=r.id;
    insert into mes2.entry_audit(actor,entry_id,action,reason,before_data,after_data)
    values(auth.uid(),r.id,'update',left(p_reason,500),to_jsonb(r),(select to_jsonb(e) from mes2.bobina_entries e where e.id=r.id));
   end if;
  end if;
 end loop;
end $$;
revoke all on function mes2.refresh_bobina_history(uuid,text,text) from public,anon,authenticated;

create or replace function public.mes2_update_entry(p_id uuid,p_produced integer,p_waste integer,p_done boolean,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare old_row mes2.bobina_entries%rowtype; expected bigint; other_total bigint; next_done boolean; next_waste integer; next_remaining numeric; order_total bigint;
begin
 if not mes2.has_permission('bobina.entry.edit') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 or p_produced is null or p_produced<0 or p_waste is null or p_waste<0 or p_done is null then raise exception 'Nieprawidłowe dane korekty wpisu';end if;
 select * into old_row from mes2.bobina_entries where id=p_id;
 if not found then raise exception 'Nie znaleziono wpisu';end if;
 perform pg_advisory_xact_lock(hashtextextended(old_row.order_id::text,73459));
 select * into old_row from mes2.bobina_entries where id=p_id for update;
 if not found then raise exception 'Nie znaleziono wpisu';end if;
 next_done:=p_done;next_waste:=case when p_done then p_waste else 0 end;next_remaining:=old_row.remaining;
 if old_row.capacity>0 and old_row.roll_length>0 then
  expected:=floor(old_row.capacity/old_row.roll_length);
  select coalesce(sum(produced),0) into other_total from mes2.bobina_entries
   where order_id=old_row.order_id and id<>p_id and coalesce(old_row.bobbin,'')<>'' and bobbin=old_row.bobbin;
  if other_total+p_produced>expected then raise exception 'Produkcja przekracza pojemność bobiny';end if;
  if next_waste>expected-other_total-p_produced then raise exception 'Odpad przekracza pozostałą pojemność bobiny';end if;
  if other_total+p_produced=expected then next_done:=true;end if;
  if next_done and next_waste=0 then next_waste:=expected-other_total-p_produced;end if;
  next_remaining:=case when next_done then 0 else greatest(expected-other_total-p_produced,0)*old_row.roll_length end;
 end if;
 select coalesce(sum(produced),0)-old_row.produced+p_produced+coalesce((select sum(delta) from mes2.bobina_corrections where order_id=old_row.order_id),0)
 into order_total from mes2.bobina_entries where order_id=old_row.order_id;
 if order_total<0 then raise exception 'Korekta spowodowałaby ujemny stan zlecenia';end if;
 update mes2.bobina_entries set produced=p_produced,waste=next_waste,done=next_done,remaining=next_remaining where id=p_id;
 insert into mes2.entry_audit(actor,entry_id,action,reason,before_data,after_data)
 values(auth.uid(),p_id,'update',trim(p_reason),to_jsonb(old_row),(select to_jsonb(e) from mes2.bobina_entries e where e.id=p_id));
 perform mes2.refresh_bobina_history(old_row.order_id,old_row.bobbin,trim(p_reason));
end $$;

create or replace function public.mes2_delete_entry(p_id uuid,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2 as $$
declare old_row mes2.bobina_entries%rowtype; remaining_total bigint;
begin
 if not mes2.has_permission('bobina.entry.delete') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 500 then raise exception 'Podaj powód usunięcia wpisu';end if;
 select * into old_row from mes2.bobina_entries where id=p_id;
 if not found then raise exception 'Nie znaleziono wpisu';end if;
 perform pg_advisory_xact_lock(hashtextextended(old_row.order_id::text,73459));
 select * into old_row from mes2.bobina_entries where id=p_id for update;
 if not found then raise exception 'Nie znaleziono wpisu';end if;
 select coalesce(sum(produced),0)+coalesce((select sum(delta) from mes2.bobina_corrections where order_id=old_row.order_id),0)
 into remaining_total from mes2.bobina_entries where order_id=old_row.order_id and id<>p_id;
 if remaining_total<0 then raise exception 'Usunięcie spowodowałoby ujemny stan zlecenia';end if;
 insert into mes2.entry_audit(actor,entry_id,action,reason,before_data,after_data) values(auth.uid(),p_id,'delete',trim(p_reason),to_jsonb(old_row),null);
 delete from mes2.bobina_entries where id=p_id;
 perform mes2.refresh_bobina_history(old_row.order_id,old_row.bobbin,trim(p_reason));
end $$;
revoke all on function public.mes2_update_entry(uuid,integer,integer,boolean,text),public.mes2_delete_entry(uuid,text) from public,anon;
grant execute on function public.mes2_update_entry(uuid,integer,integer,boolean,text),public.mes2_delete_entry(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
