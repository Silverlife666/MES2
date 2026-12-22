# Kontrola Bobiny

## Zakres
Test w odizolowanym projekcie Supabase sprawdza domyślne role administratora, właściciela i operatora. Tworzy tymczasowe konta i rekordy w transakcji, która jest wycofywana. Nie uruchamiać na bazie produkcyjnej.

## Uruchomienie
Po zalogowaniu CLI i połączeniu z projektem testowym:

```powershell
supabase db query --linked --project-ref tjzbworbytwxmrkbhoee --file backend/checks/bobina-role-check.sql
```

Test obejmuje ustawienia, tworzenie i edycję zlecenia, korektę, zmianę, konfigurację, dodanie/edycję/usunięcie wpisu, magazyn i plan. Nieoczekiwany wynik kończy test błędem. Operator ma domyślnie dostęp do dodawania wpisów i zmian; pozostałe zapisy są blokowane.

## Wynik kontroli 22.12.2026
Administrator i właściciel: 11/11 operacji poprawnych. Operator: odczyt ustawień i dodawanie wpisów oraz zmian poprawne, pozostałe zapisy odrzucone. Test obejmuje reguły bazy, z pominięciem interfejsu i HTTP.

Poprawiono formularze edycji zleceń i wpisów, usuwając zależność od okien prompt/confirm przeglądarki. Adapter pokazuje komunikaty serwera i poprawnie obsługuje odpowiedzi bez treści.

## Kontrola kolejnych modułów
Sprawdzić kolejno odczyt, dodawanie, edycję, usuwanie, import, eksport, raporty i ustawienia. Powtórzyć dla każdej roli oraz sprawdzić odmowę dostępu do operacji zabronionych. Weryfikować wynik w bazie i dzienniku audytu. Testować w izolowanym środowisku, zachowując możliwość wycofania danych testowych.

## Historia i działania na zleceniach
Migracje 017 i 018 umożliwiają korektę starszych wpisów oraz rozdzielają edycję, zamknięcie i usunięcie zlecenia. Usunięcie ukrywa zlecenie z listy, zachowując wpisy i historię audytu.

Kontrole transakcyjne `bobina-history-check.sql` i `bobina-order-actions-check.sql` sprawdzają korektę i usuwanie starszych wpisów oraz uprawnienia do usunięcia zleceń. Wszystkie zmiany testowe są wycofywane.
