-- Wyłącznie odizolowana baza testowa MES2.
begin;
create or replace function public.mes2_test_save_stock(p_paper text,p_capacity numeric,p_quantity integer,p_operation text)
returns void language plpgsql security definer set search_path=pg_catalog,mes2_test as $$
declare previous mes2_test.bobina_stock%rowtype; qty bigint; used bigint;
begin
 if not mes2_test.has_permission('bobina.stock') then raise exception 'Brak uprawnień' using errcode='42501';end if;
 if length(trim(coalesce(p_paper,''))) not between 1 and 100 or p_capacity is null or p_capacity<=0 or p_quantity is null or p_quantity<0 or p_operation not in ('count','delivery') then raise exception 'Nieprawidłowe dane magazynu';end if;
 perform pg_advisory_xact_lock(hashtextextended(trim(p_paper)||':'||p_capacity::text,73461));
 select * into previous from mes2_test.bobina_stock where paper=trim(p_paper) and capacity=p_capacity order by created_at desc,id desc limit 1;
 if p_operation='delivery' then
  if previous.id is null or p_quantity=0 then raise exception 'Dostawa wymaga wcześniejszego stanu i dodatniej ilości';end if;
  select count(*) into used from (
   select order_id,lower(trim(bobbin)),capacity,roll_length,paper,min(created_at) first_at
   from mes2_test.bobina_entries where paper=trim(p_paper) and capacity=p_capacity and coalesce(trim(bobbin),'')<>''
   group by order_id,lower(trim(bobbin)),capacity,roll_length,paper
  ) t where first_at>previous.created_at;
  qty:=previous.quantity-used+p_quantity;
 else qty:=p_quantity;end if;
 if qty<0 or qty>2147483647 then raise exception 'Nieprawidłowy wynik stanu';end if;
 insert into mes2_test.bobina_stock(paper,capacity,quantity,created_by) values(trim(p_paper),p_capacity,qty::integer,auth.uid());
end $$;
revoke all on function public.mes2_test_save_stock(text,numeric,integer,text) from public,anon;
grant execute on function public.mes2_test_save_stock(text,numeric,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;