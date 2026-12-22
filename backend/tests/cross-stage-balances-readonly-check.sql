-- Kontrola bieżących sald bez zmiany danych.
begin read only;
select set_config('request.jwt.claim.sub',(select user_id::text from mes2_test.members where role='admin' and active limit 1),true);
do $$ declare p jsonb; g jsonb; o jsonb; t jsonb; b jsonb; made bigint; packed bigint; shortage bigint; glued bigint; begin
 p:=public.mes2_test_packing_snapshot();g:=public.mes2_test_glue_snapshot();
 for o in select value from jsonb_array_elements(p->'orders') loop
  select value into t from jsonb_array_elements(g->'orders') where value->>'id'=o->>'id';
  if t is null then raise exception 'Brak zlecenia w Klejeniu';end if;
  b:=p->'balances'->(o->>'id');made:=(o->>'produced')::bigint;
  packed:=coalesce((b->>'packed')::bigint,0);shortage:=coalesce((b->>'shortage')::bigint,0);glued:=(t->>'glued')::bigint;
  if made is distinct from (t->>'produced')::bigint or packed is distinct from (t->>'packed')::bigint
   or shortage is distinct from (t->>'shortage')::bigint or (o->>'glued')::bigint is distinct from glued then
   raise exception 'Niezgodne salda między etapami';
  end if;
  if made<packed+shortage or packed<glued or least(made,packed,shortage,glued)<0 then
   raise exception 'Ujemne saldo WIP';
  end if;
 end loop;
end $$;
rollback;
