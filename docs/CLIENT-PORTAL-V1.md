# Panel Klienta v1 — projekt testowy

## Jak działa połączenie

1. Klient otwiera osobną stronę `portal/` przez HTTPS i loguje się na konto zaproszone przez Emburn.
2. Supabase Auth wydaje sesję. Baza przypina konto do jednej firmy i filtruje dokumenty po firmie oraz statusie publikacji.
3. Dokumenty są w prywatnym zasobniku `portal-private`; strona prosi o odnośnik pobrania ważny 60 sekund dopiero po zalogowaniu.
4. Klient może wysłać projekt. Plik i jego zgłoszenie są widoczne klientowi, a MES może zmienić status i dodać odpowiedź.
5. W module MES dodanym w `src/modules.js` właściciel lub administrator zaprasza konta, dodaje pliki jako szkice, publikuje/wstrzymuje dokumenty i obsługuje projekty.

Wersja testowa wskazuje projekt `tjzbworbytwxmrkbhoee`. Nie używa danych firmowej bazy. Nie ma połączenia z NAS; pliki są ręcznie przesyłane do prywatnego Supabase Storage. Docelowy łącznik powinien działać jednostronnie: agent w firmowej sieci odczytuje zatwierdzony folder NAS i wysyła wybrane pliki do prywatnego zasobnika. Portal nie powinien uzyskiwać dostępu do NAS.

## Co zawiera v1

- osobne logowanie klienta i odrzucenie kont bez aktywnego przypisania do firmy;
- dokumenty wspólne lub dla wskazanej firmy, szkic, publikacja i wstrzymanie;
- przesyłanie projektu klienta oraz status i odpowiedź widoczne po zalogowaniu;
- konta klientów tworzone przez zaproszenie e-mail, bez nadawania im dostępu do MES.

## Przygotowane pliki

- `backend/test-migrations/066-client-portal-v1.sql` — tabele, funkcje, RLS i prywatny bucket. Na początku ma blokadę wymuszającą wskazanie projektu testowego.
- `backend/test-migrations/066-rollback-client-portal-v1.sql` — cofnięcie; przerywa działanie, jeśli portal ma choć jedną firmę, konto, publikację, projekt lub plik.
- `supabase/functions/mes2-client-portal-admin/index.ts` — serwerowe zaproszenie kont; klucz `service_role` nie trafia do przeglądarki.
- `src/client-portal-admin.js` i wpis w `src/modules.js` — panel administracyjny w MES.
- `portal/` — osobna strona klienta i tymczasowy panel administratora testowego z testowym adresem i kluczem publicznym.

## Kolejność wdrożenia testowego

1. Projekt testowy korzysta ze schematu `mes2_test`; migracja ma nazwy RPC z prefiksem `mes2_test_`.
2. Migracja `066-client-portal-v1.sql` została zastosowana w projekcie `tjzbworbytwxmrkbhoee`. Tworzy nowe tabele i funkcje, dodaje prawa właściciela/administratora i prywatny bucket. Nie zmienia danych produkcyjnych.
3. W Authentication → URL Configuration projektu testowego dodać do dozwolonych adresów dokładnie `https://silverlife666.github.io/MES2/portal/`. Zaproszenia i linki do ustawienia hasła muszą wracać pod ten adres, a nie do lokalnego `localhost:3000`.
4. Wdrożyć Edge Function do projektu testowego z sekretem `MES2_EXPECTED_PROJECT_REF=tjzbworbytwxmrkbhoee`. Supabase dostarcza pozostałe standardowe sekrety funkcji. Funkcja wymaga aktywnej sesji MES i praw `module.client-portal.access` oraz `client-portal.manage`.
5. Panel administratora testowego znajduje się pod `portal/admin.html`; zalogować się kontem MES z uprawnieniami do zarządzania portalem. Zalogować klienta na stronie portalu i sprawdzić, że bez sesji lista dokumentów i plików nie jest zwracana.
6. Utworzyć dokument jako szkic, opublikować go dla firmy A, sprawdzić pobranie z konta A i odmowę dostępu kontu firmy B. Wstrzymać publikację i powtórzyć próbę.
7. Wysłać projekt jako klient, zmienić status i odpowiedź w MES, sprawdzić, że widzi je wyłącznie właściwa firma.

## Zasady bezpieczeństwa i cofnięcie

- Tylko HTTPS; dane z portalu nie są dostępne bez tokenu logowania.
- Klucz publiczny może znajdować się w stronie. Klucz `service_role` pozostaje wyłącznie w Edge Function.
- Storage jest prywatny; RLS ogranicza odczyt do opublikowanych dokumentów własnej firmy i własnych projektów klienta.
- SQL cofający najpierw sprawdza, czy nie ma żadnych danych ani plików. Jeśli są, przerywa bez usuwania. Najpierw należy wykonać kopię i podjąć osobną decyzję o przeniesieniu danych.
- Ta migracja jest wyłącznie testowa. Do produkcji przygotuję oddzielną migrację z guardem firmowego projektu, po przeglądzie wyników i wyraźnej zgodzie.

## Poza zakresem v1

Synchronizacja z NAS, certyfikaty z NAS, akceptacja E-Order/impozycji i historia zatwierdzeń nie są jeszcze podłączone. Można je dodać po sprawdzeniu podstawowego dostępu dokumentów i kont klientów.
