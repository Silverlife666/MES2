-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Granularne uprawnienia Pakowania 2.0.
-- Uruchamiać wyłącznie w odizolowanym projekcie Supabase testowym.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order) values
('pakowanie.entry.add','pakowanie','Wpisy i kolejka','Dodawanie wpisów pakowania','Rejestrowanie spakowanych sztuk, braków rolek, odpadu i przestojów.',301),
('pakowanie.entry.read_own','pakowanie','Wpisy i kolejka','Podgląd własnych wpisów','Podgląd wpisów pakowania własnego pracownika.',302),
('pakowanie.entry.read_all','pakowanie','Wpisy i kolejka','Podgląd wpisów wszystkich','Podgląd wpisów pakowania całego zespołu.',303),
('pakowanie.entry.edit','pakowanie','Wpisy i kolejka','Edycja wpisów','Poprawianie zapisanych wpisów pakowania.',304),
('pakowanie.entry.delete','pakowanie','Wpisy i kolejka','Usuwanie wpisów','Usuwanie zapisanych wpisów pakowania.',305),
('pakowanie.queue.view','pakowanie','Wpisy i kolejka','Kolejka do pakowania','Podgląd zleceń i ilości oczekujących na pakowanie (WIP 1).',306),
('pakowanie.orders.view','pakowanie','Widoki i raporty','Postęp zleceń','Podgląd postępu produkcji, pakowania oraz sald WIP per zlecenie.',307),
('pakowanie.wip.view','pakowanie','Widoki i raporty','Bufory WIP','Podgląd buforów WIP 1 i WIP 2.',308),
('pakowanie.summary.view','pakowanie','Widoki i raporty','Podsumowanie','Podgląd podsumowań ilości, odpadów i wydajności.',309),
('pakowanie.reports.view','pakowanie','Widoki i raporty','Raporty','Podgląd raportów Pakowania.',310),
('pakowanie.reports.export','pakowanie','Widoki i raporty','Eksport raportów','Pobieranie PDF, XLSX, ODS, CSV i XML.',311),
('pakowanie.waste.view','pakowanie','Widoki i raporty','Odpad wg przyczyn','Podgląd zestawień odpadu według przyczyn.',312),
('pakowanie.corrections.view','pakowanie','Kontrola i ustawienia','Podgląd korekt','Podgląd historii korekt Pakowania.',313),
('pakowanie.corrections.add','pakowanie','Kontrola i ustawienia','Dodawanie korekt','Dodawanie korekt spakowanych sztuk i braków rolek.',314),
('pakowanie.config.view','pakowanie','Kontrola i ustawienia','Podgląd konfiguracji','Podgląd konfiguracji Pakowania.',315),
('pakowanie.config.manage','pakowanie','Kontrola i ustawienia','Zmiana konfiguracji','Zmiana pracowników, norm, przyczyn odpadu i ustawień raportu.',316),
('pakowanie.data.import_export','pakowanie','Kontrola i ustawienia','Import / eksport danych','Importowanie i pobieranie kopii danych Pakowania.',317),
('pakowanie.log.view','pakowanie','Kontrola i ustawienia','Dziennik zdarzeń','Podgląd historii operacji Pakowania.',318)
on conflict(permission_key) do update set module_key=excluded.module_key,section=excluded.section,title=excluded.title,description=excluded.description,sort_order=excluded.sort_order;

-- Administrator i właściciel: cały moduł. Operator: rejestruje pakowanie
-- i widzi kolejkę oraz własną historię wpisów.
insert into mes2.role_permissions(role,permission_key,allowed)
select 'admin',permission_key,true from mes2.permission_catalog where module_key='pakowanie'
on conflict(role,permission_key) do nothing;
insert into mes2.role_permissions(role,permission_key,allowed)
select 'owner',permission_key,true from mes2.permission_catalog where module_key='pakowanie'
on conflict(role,permission_key) do nothing;
insert into mes2.role_permissions(role,permission_key,allowed) values
('operator','module.pakowanie.access',true),
('operator','pakowanie.entry.add',true),
('operator','pakowanie.entry.read_own',true),
('operator','pakowanie.queue.view',true)
on conflict(role,permission_key) do nothing;

commit;
