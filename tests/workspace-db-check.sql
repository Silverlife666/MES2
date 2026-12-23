-- Uruchamiaj po migracji 059 w odizolowanej bazie testowej.
set test.uid='11111111-1111-1111-1111-111111111111';
set test.permissions='all';
do $$
declare d jsonb:='{"records":[],"stock":[],"orders":[],"archive":[],"assignments":{}}'; r jsonb;
begin
 r:=public.mes2_workspace_snapshot('calc-swm');
 if r->>'version'<>'0' then raise exception 'Oczekiwano pustej bazy'; end if;
 r:=public.mes2_workspace_save('calc-swm',d,0,false);
 if r->>'version'<>'1' then raise exception 'Brak wersji'; end if;
 begin
  perform public.mes2_workspace_save('calc-swm',d,0,false);
  raise exception 'Brak ochrony konfliktu';
 exception when serialization_failure then null;
 end;
 begin
  perform public.mes2_workspace_save('calc-swm','{"records":{}}',1,false);
  raise exception 'Brak walidacji';
 exception when others then
  if sqlerrm='Brak walidacji' then raise; end if;
 end;
end $$;
set test.permissions='none';
do $$ begin
 begin
  perform public.mes2_workspace_snapshot('calc-swm');
  raise exception 'Brak ochrony odczytu';
 exception when insufficient_privilege then null;
 end;
end $$;
