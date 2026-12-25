# Emburn MES 2.0

Wewnętrzny system zarządzania produkcją. Interfejs działa w przeglądarce i korzysta ze wspólnej firmowej bazy Supabase. Dostęp wymaga indywidualnego konta i uprawnień nadawanych w Administracji.

## Moduły

Bobina, Pakowanie, Klejenie, Hala, Magazyn (W budowie), Karta pracy, ATM, Plan produkcji, Harmonogram Biuro, Packing List, Zamówienia, TDS i PPWR.

## Uruchomienie lokalne

W katalogu repozytorium uruchom `python -m http.server 8080` i otwórz http://localhost:8080. Konfiguracja wskazuje firmową bazę, więc zapisy z lokalnego interfejsu mogą zmienić dane firmowe. Do testów używaj odizolowanego środowiska lub testów z podstawionymi odpowiedziami.

## Kontrole

`node --test backend/checks/*.test.mjs`

GitHub Actions sprawdza składnię i testy przy zmianach w main. Skrypty SQL w backend/checks mają własne instrukcje uruchomienia. Migracje w backend/production-migrations wymagają świadomego wskazania projektu i zgody w sesji.

## Bezpieczeństwo i kopie

Dane i uprawnienia są kontrolowane w Supabase. Publiczny hosting udostępnia pliki interfejsu, a dostęp do danych wymaga sesji. Klucze administracyjne i hasła nie mogą trafić do repozytorium. Procedury kopii i przywracania opisano w docs/operacje.md.

## Wydania

Instrukcja instalacji i aktualizacji platform znajduje się w docs/platformy.md. Oznaczenia „test” w nazwach historycznych migracji zachowano dla identyfikowalności.
Raport przejścia i stabilizacji opisano w docs/przejscie-2.0.md.
