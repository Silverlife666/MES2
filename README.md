# Emburn MES 2.0 — szkielet lokalny

To pierwszy etap budowy w oddzielnym katalogu. Zawiera wspólną nawigację, miejsce dla dwunastu modułów i makietę administracji na fikcyjnych danych. Bobina → Pakowanie → Klejenie to etapy procesu, Hala podsumowuje te trzy etapy, a Karta pracy i ATM są osobnymi obszarami. Oddzielny widok online korzysta z testowego Supabase i testowych ról; nie ma połączenia z produkcją.

Bobina jest prototypem lokalnym: zapisuje wyłącznie fikcyjne dane w przeglądarce na localhost i nie synchronizuje ich z produkcją. Częściowo dostępne są zlecenia, wpisy, magazyn, korekty, zmiany i raporty. Role w interfejsie są symulowane. Oddzielny widok online jest połączony z osobnym projektem testowym Supabase. Schemat i instrukcje są w katalogu backend.

## Uruchomienie lokalne

Kliknij dwukrotnie plik `1-URUCHOM-BOBINE-TEST.cmd`. Przeglądarka otworzy testowy widok logowania. Pozostaw otwarte okno serwera podczas pracy; zamknięcie go zatrzyma serwer. Dane konta wyświetlisz plikiem `pokaz-konto-testowe.cmd`.

## Plan bezpiecznej integracji

1. Rozpoznać aktualne funkcje i scenariusze każdego modułu, w tym zależność PPWR → Packing List.
2. Przygotować odrębne środowisko testowe, wersjonowane schematy oraz odtwarzalne kopie, bez rzeczywistych danych pracowników.
3. Zaprojektować tożsamość oraz serwerowe role i uprawnienia; ukrywanie przycisków nie stanowi zabezpieczenia.
4. Przenieść pierwszy moduł i przetestować funkcje, konflikty synchronizacji i zachowanie offline.
5. Zintegrować kolejne moduły, powiadomienia i dystrybucję Android/Windows/PWA po przetestowaniu w izolacji.
6. Zaplanować wdrożenie równoległe i wycofanie przed jakąkolwiek zmianą produkcyjną.

Nie umieszczaj tutaj tokenów, haseł, kluczy podpisujących ani rzeczywistych danych firmowych. Ostateczny wybór Tauri/Capacitor i szczegóły logowania wymagają osobnego sprawdzenia zgodności ze starymi klientami.


### Bobina: eksport i zmiany w prototypie
Raporty PDF, XLSX i XML oraz wznowienie bobiny i przestoje korzystają wyłącznie z lokalnych danych fikcyjnych. Eksporty są uproszczone względem systemu produkcyjnego. Domyślne godziny zmian 06–14, 14–22 i 22–06 można zmieniać w symulacji administratora. Dodano normy i oznaczanie zmian do sprawdzenia; raporty i uprawnienia pozostają prototypem. Przełącznik ról jest symulacją, nie logowaniem ani zabezpieczeniem. Biblioteki jsPDF 3.0.3 i SheetJS 0.18.5 są lokalne; pliki licencyjne i czcionka Liberation Sans znajdują się w vendor.

## Bobina online w projekcie testowym

Link „Otwórz Bobinę z logowaniem testowym” prowadzi do osobnego, ograniczonego widoku online. Jest połączony wyłącznie z projektem tjzbworbytwxmrkbhoee. Trzy fikcyjne konta testowe mają lokalnie zapisane hasła chronione przez Windows; aby wyświetlić dane wybranego konta na tym komputerze, uruchom pokaz-konto-testowe.cmd. Nie publikuj tych danych. Utworzono polityki dla wpisów, zmian, korekt, magazynu i zarządzania rolami. Widok online łączy korekty i magazyn z podstawowymi obliczeniami oraz eksportem raportów. Wpisy bez numeru bobiny nie pomniejszą stanu, planowany odpad wynosi 1%, a pełna zgodność ze starą wersją nie jest jeszcze potwierdzona. Sesja nie odnawia się i po odświeżeniu trzeba się ponownie zalogować. Role i obliczenia są testowe, a panel demonstracyjny nadal działa osobno.


### Postęp przenoszenia Bobiny — 19.12.2026

W osobnym widoku online dopięto testowy zapis szczegółów wpisu (przestój, przyczyna przestoju, przyczyna odpadu i uwagi), automatyczne wyliczenie odpadu przy ręcznym zakończeniu bobiny oraz chronologiczne wybieranie ostatniego stanu z dokładnością pełnego znacznika czasu. Migracje `backend/007-entry-details-test.sql` i `backend/008-entry-corrections-test.sql` zostały zastosowane wyłącznie w projekcie `tjzbworbytwxmrkbhoee`. Właściciel i administrator mogą poprawić lub usunąć ostatni wpis bobiny; powód jest wymagany, a zmiana trafia do chronionego dziennika audytowego. Starszego wpisu nie można zmienić, jeśli późniejsze wpisy tej bobiny zależą od jego stanu.

Test przeglądarkowy w Supabase testowym przeszedł dla cyklu bobiny 60 + 30 + 5 szt.: reszta 400 → 100 → 0 m, przy ręcznym zamknięciu odpad 5 szt. / 50 m. Sprawdzono także korektę, bilans magazynu, eksport XLSX/PDF/XML oraz zapis i raportowanie przestoju, jego przyczyny, przyczyny odpadu i uwag. Test UI potwierdził edycję i usunięcie ostatniego wpisu z audytem oraz blokadę edycji starszego wpisu. Osobny test konta operatora potwierdził widoczność wyłącznie jego wpisów oraz odmowę dostępu do magazynu, korekt, raportów, edycji/usunięcia i funkcji administratora. To nadal etap migracji; edycja i usuwanie wpisów, zgodność wszystkich ekranów i raportów ze starą Bobiną oraz logika planowania pozostają do przeniesienia.
### Kolejne przeniesione funkcje Bobiny — zlecenia

W migracji `backend/009-order-scheduling-test.sql` dodano termin realizacji zlecenia, jego edycję i zamykanie/ponowne otwieranie. Zmiany właściciel/admin zapisują powód, stan przed/po i autora w odseparowanym dzienniku audytowym. Tworzenie zleceń odbywa się kontrolowaną funkcją serwerową, sprawdza duplikaty nazw bez względu na wielkość liter i nie ujawnia uprawnień do bezpośredniej edycji tabeli. Zamkniętych zleceń nie można wybrać do nowego wpisu ani wznowić ich bobin. Migracja działa wyłącznie w projekcie `tjzbworbytwxmrkbhoee`.


### Klejenie — etap 3 w prototypie lokalnym
Klejenie odczytuje zlecenia i dane Bobiny oraz Pakowania, zapisuje wpisy wyłącznie w lokalnym magazynie przeglądarki i aktualizuje WIP 2 = spakowano − wykonano w Klejeniu. Dostępne są kolejka, wpisy, podsumowanie, odpad według przyczyn, bilans trzech etapów, korekty, konfiguracja, import/eksport JSON i dziennik. Migrację uprawnień ackend/013-klejenie-permissions-test.sql stosować wyłącznie w projekcie 	jzbworbytwxmrkbhoee po wcześniejszym ustawieniu pp.mes2_isolated_test=yes; nie uruchamiać jej w produkcji. Role w lokalnym prototypie są symulowane.

## Web demo deployment

This is a static, demonstrative build of MES 2.0. It stores demo data in each visitor's browser and is not connected to the company's production database. Do not enter real company or employee data.

GitHub Pages publishes the website publicly, even when its source repository is private. Keep production credentials and data out of this project. The GitHub Actions workflow in `.github/workflows/pages.yml` publishes the repository root after it is pushed to the `main` branch. In the repository settings, set Pages deployment source to GitHub Actions.

The local Supabase CLI metadata directory is excluded from Git by `.gitignore`.
