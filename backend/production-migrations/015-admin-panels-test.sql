-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Centralna administracja MES 2.0 — tylko odizolowany projekt testowy.
-- Migracja jest dodatkiem: nie usuwa członków, nadpisań ani zapisanych ustawień.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

-- Szczegółowe prawa Karty pracy zachowują jej dotychczasowe logowanie.
insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order) values
('karta.entry.add','karta','Karta pracy · operacje','Dodawanie pozycji','Rejestrowanie pozycji karty pracy.',501),
('karta.entry.edit','karta','Karta pracy · operacje','Edycja pozycji','Poprawianie zapisanych pozycji.',502),
('karta.summary.view','karta','Karta pracy · widoki','Podsumowanie i statystyki','Podgląd podsumowania i statystyk szczegółowych.',503),
('karta.export.pdf','karta','Karta pracy · operacje','Eksport PDF','Generowanie kart i raportów PDF.',504),
('karta.log.view','karta','Karta pracy · widoki','Dziennik','Podgląd dziennika zmian.',505),
('karta.config.manage','karta','Karta pracy · administracja','Konfiguracja','Zmiana ustawień Karty pracy.',506),
('atm.entry.add','atm','ATM · wpisy','Dodawanie wpisów pracy','Rejestrowanie cięcia i pracy.',601),
('atm.entry.edit','atm','ATM · wpisy','Edycja wpisów','Poprawianie zapisanych wpisów.',602),
('atm.entry.delete','atm','ATM · wpisy','Usuwanie wpisów','Usuwanie zapisanych wpisów.',603),
('atm.changeover.add','atm','ATM · przezbrojenia','Dodawanie przezbrojeń','Rejestrowanie przezbrojeń maszyn.',604),
('atm.changeover.edit','atm','ATM · przezbrojenia','Edycja przezbrojeń','Poprawianie zapisanych przezbrojeń.',605),
('atm.changeover.delete','atm','ATM · przezbrojenia','Usuwanie przezbrojeń','Usuwanie zapisanych przezbrojeń.',606),
('atm.reports.view','atm','ATM · raporty','Raporty','Podgląd raportów ATM.',607),
('atm.reports.export','atm','ATM · raporty','Eksport raportów','Pobieranie zestawień ATM.',608),
('atm.data.manage','atm','ATM · dane','Import / eksport','Przenoszenie lokalnego archiwum ATM.',609),
('atm.calculator.view','atm','ATM · kalkulator','Kalkulator','Dostęp do kalkulatora ATM.',610),
('atm.config.manage','atm','ATM · administracja','Konfiguracja','Zmiana ustawień ATM.',611),
('atm.log.view','atm','ATM · administracja','Dziennik','Podgląd historii operacji ATM.',612),
('harmonogram.plan.view','harmonogram','Plan produkcji','Podgląd planu','Podgląd tygodniowego planu produkcji.',701),
('harmonogram.plan.edit','harmonogram','Plan produkcji','Edycja planu','Dodawanie, zmiana, przenoszenie i usuwanie przypisań planu.',702),
('harmonogram.people.manage','harmonogram','Plan produkcji','Pracownicy','Zarządzanie listą pracowników planu produkcji.',703),
('harmonogram.export.pdf','harmonogram','Plan produkcji','Eksport PDF','Generowanie PDF planu produkcji.',704),
('dostawy.plan.view','dostawy','Harmonogram – Biuro','Podgląd harmonogramu','Podgląd zadań i dostaw.',801),
('dostawy.plan.edit','dostawy','Harmonogram – Biuro','Edycja harmonogramu','Dodawanie, zmiana i usuwanie zadań oraz dostaw.',802),
('dostawy.people.manage','dostawy','Harmonogram – Biuro','Osoby i firmy','Zarządzanie listą osób i firm w harmonogramie.',803),
('dostawy.export.pdf','dostawy','Harmonogram – Biuro','Eksport PDF','Generowanie PDF harmonogramu.',804)
on conflict(permission_key) do update set module_key=excluded.module_key,section=excluded.section,title=excluded.title,description=excluded.description,sort_order=excluded.sort_order;

-- Administrator zawsze ma pełny dostęp; pozostałe wartości są domyślne i edytowalne.
insert into mes2.role_permissions(role,permission_key,allowed)
select 'admin',permission_key,true from mes2.permission_catalog
where module_key in ('karta','atm','dostawy')
on conflict(role,permission_key) do nothing;

insert into mes2.role_permissions(role,permission_key,allowed) values
('operator','module.atm.access',true),
('operator','atm.entry.add',true),('operator','atm.changeover.add',true),
('owner','module.atm.access',true),
('owner','atm.entry.add',true),('owner','atm.entry.edit',true),('owner','atm.entry.delete',true),
('owner','atm.changeover.add',true),('owner','atm.changeover.edit',true),('owner','atm.changeover.delete',true),
('owner','atm.reports.view',true),('owner','atm.reports.export',true),('owner','atm.data.manage',true),('owner','atm.calculator.view',true),
('admin','module.atm.access',true),
('operator','karta.entry.add',true),
('operator','module.karta.access',true),
('owner','module.karta.access',true),('owner','karta.entry.add',true),('owner','karta.entry.edit',true),('owner','karta.summary.view',true),('owner','karta.export.pdf',true),('owner','karta.log.view',true),
('owner','karta.config.manage',true),
('admin','module.karta.access',true),
('operator','module.harmonogram.access',true),('operator','harmonogram.plan.view',true),('operator','harmonogram.export.pdf',true),
('owner','module.harmonogram.access',true),('owner','harmonogram.plan.view',true),('owner','harmonogram.plan.edit',true),('owner','harmonogram.people.manage',true),('owner','harmonogram.export.pdf',true),
('admin','module.harmonogram.access',true),('admin','harmonogram.plan.view',true),('admin','harmonogram.plan.edit',true),('admin','harmonogram.people.manage',true),('admin','harmonogram.export.pdf',true),
('operator','module.dostawy.access',true),('operator','dostawy.plan.view',true),('operator','dostawy.export.pdf',true),
('owner','module.dostawy.access',true),('owner','dostawy.plan.view',true),('owner','dostawy.plan.edit',true),('owner','dostawy.people.manage',true),('owner','dostawy.export.pdf',true),
('admin','module.dostawy.access',true),('admin','dostawy.plan.view',true),('admin','dostawy.plan.edit',true),('admin','dostawy.people.manage',true),('admin','dostawy.export.pdf',true)
on conflict(role,permission_key) do nothing;

commit;
