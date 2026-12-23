-- Kandydat produkcyjny. Wymaga ręcznego wskazania projektu i zgody w sesji.
do $$ begin
 if current_setting('app.mes2_production_target',true) is distinct from 'hjadatjvyrjexgmicggi'
 or current_setting('app.mes2_production_approved',true) is distinct from 'yes' then
 raise exception 'Odmowa: brak zatwierdzonego projektu produkcyjnego'; end if;
end $$;
-- Granularne uprawnienia Klejenia 2.0.
-- Uruchamiać wyłącznie w odizolowanym projekcie Supabase testowym tjzbworbytwxmrkbhoee.
begin;
do $$ begin
  if current_setting('app.mes2_production_approved', true) is distinct from 'yes' then
    raise exception 'Odmowa: wymagane jawne oznaczenie odizolowanego środowiska testowego';
  end if;
end $$;

insert into mes2.permission_catalog(permission_key,module_key,section,title,description,sort_order) values
('klejenie.entry.add','klejenie','Wpisy i kolejka','Dodawanie wpisów klejenia','Rejestrowanie wykonania, przestojów i odpadu komponentów.',401),
('klejenie.entry.read_own','klejenie','Wpisy i kolejka','Podgląd własnych wpisów','Podgląd wpisów utworzonych przez zalogowanego pracownika.',402),
('klejenie.entry.read_all','klejenie','Wpisy i kolejka','Podgląd wpisów wszystkich','Podgląd wpisów klejenia całego zespołu.',403),
('klejenie.entry.edit','klejenie','Wpisy i kolejka','Edycja wpisów','Poprawianie zapisanych wpisów klejenia.',404),
('klejenie.entry.delete','klejenie','Wpisy i kolejka','Usuwanie wpisów','Usuwanie zapisanych wpisów klejenia.',405),
('klejenie.queue.view','klejenie','Wpisy i kolejka','Kolejka WIP 2','Podgląd ilości spakowanych oczekujących na Klejenie.',406),
('klejenie.orders.view','klejenie','Widoki i raporty','Postęp zleceń','Podgląd wspólnego postępu Bobiny, Pakowania i Klejenia.',407),
('klejenie.plan.view','klejenie','Widoki i raporty','Plan produkcji','Podgląd kolejności produkcji ustawionej w Bobinie.',408),
('klejenie.summary.view','klejenie','Widoki i raporty','Podsumowanie','Podgląd ilości, wydajności, pracowników i postępu zleceń.',409),
('klejenie.waste.view','klejenie','Widoki i raporty','Odpad wg przyczyn','Podgląd odpadu okładek, kartoników, filtrów i display.',410),
('klejenie.balance.view','klejenie','Widoki i raporty','Bilans zleceń','Podgląd bilansu trzech etapów produkcji.',411),
('klejenie.reports.export','klejenie','Widoki i raporty','Eksport raportów','Pobieranie raportu PDF i zestawień CSV.',412),
('klejenie.corrections.view','klejenie','Kontrola i ustawienia','Podgląd korekt','Podgląd historii korekt Klejenia.',413),
('klejenie.corrections.add','klejenie','Kontrola i ustawienia','Dodawanie korekt','Korygowanie wykonania Klejenia i odpadów.',414),
('klejenie.config.view','klejenie','Kontrola i ustawienia','Podgląd konfiguracji','Podgląd ustawień Klejenia.',415),
('klejenie.config.manage','klejenie','Kontrola i ustawienia','Zmiana konfiguracji','Zmiana pracowników, norm, przyczyn i ustawień raportu.',416),
('klejenie.data.import_export','klejenie','Kontrola i ustawienia','Import / eksport danych','Importowanie lub pobieranie kopii lokalnych danych Klejenia.',417),
('klejenie.log.view','klejenie','Kontrola i ustawienia','Dziennik zdarzeń','Podgląd historii operacji Klejenia.',418)
on conflict(permission_key) do update set module_key=excluded.module_key,section=excluded.section,title=excluded.title,description=excluded.description,sort_order=excluded.sort_order;

-- Admin i właściciel: pełny moduł. Operator: dostęp do wpisów, kolejki i planu.
insert into mes2.role_permissions(role,permission_key,allowed)
select r.role,c.permission_key,true
from (values ('admin'),('owner')) r(role)
cross join mes2.permission_catalog c
where c.module_key='klejenie'
on conflict(role,permission_key) do nothing;
insert into mes2.role_permissions(role,permission_key,allowed) values
('operator','module.klejenie.access',true),
('operator','klejenie.entry.add',true),
('operator','klejenie.entry.read_own',true),
('operator','klejenie.queue.view',true),
('operator','klejenie.plan.view',true)
on conflict(role,permission_key) do nothing;

commit;
