-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
begin;
do $$ begin if current_setting('app.mes2_production_approved',true) is distinct from 'yes' then raise exception 'Wymagane środowisko testowe';end if;end $$;
create table if not exists mes2.planned_cards(
 number text primary key,payload jsonb not null,updated_at timestamptz not null default now(),updated_by uuid not null references auth.users(id)
);
alter table mes2.planned_cards enable row level security;
revoke all on mes2.planned_cards from public,anon,authenticated;
create or replace function public.mes2_publish_card(p_number text,p_payload jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,mes2 as $$
begin
 if auth.uid() is null or not mes2.has_permission('module.zamowienia.access') or not mes2.has_permission('zamowienia.document.edit') then raise exception 'Brak prawa przekazania karty' using errcode='42501';end if;
 if length(trim(coalesce(p_number,''))) not between 1 and 160 or jsonb_typeof(p_payload->'items') is distinct from 'array' or jsonb_array_length(p_payload->'items')=0 then raise exception 'Nieprawidłowa karta';end if;
 insert into mes2.planned_cards(number,payload,updated_by) values(p_number,p_payload,auth.uid())
 on conflict(number) do update set payload=excluded.payload,updated_at=clock_timestamp(),updated_by=excluded.updated_by;
end $$;
create or replace function public.mes2_planned_cards() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,mes2 as $$
begin
 if auth.uid() is null or not mes2.has_permission('module.karta.access') then raise exception 'Brak dostępu do Karty pracy' using errcode='42501';end if;
 return coalesce((select jsonb_agg(payload||jsonb_build_object('number',number) order by updated_at desc) from mes2.planned_cards),'[]'::jsonb);
end $$;
revoke all on function public.mes2_publish_card(text,jsonb),public.mes2_planned_cards() from public,anon;
grant execute on function public.mes2_publish_card(text,jsonb),public.mes2_planned_cards() to authenticated;
notify pgrst,'reload schema';
commit;
