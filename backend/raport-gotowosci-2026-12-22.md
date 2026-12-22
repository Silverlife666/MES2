# Wynik uzupełnień i testów – 22.12.2026

## Wykonano na środowisku testowym
- Pełny raport zlecenia PDF w Klejeniu z historią Bobiny, Pakowania i korektami; wymaga uprawnień odczytu wszystkich etapów.
- Przekazanie planu z Zamówień do centralnej Karty pracy. Wybór planu w Karcie uzupełnia formularz.
- Eksport Packing List do ODS i arkusza myRaben.
- Pobieranie dostaw ze wspólnej bazy Packing List do Harmonogramu Biuro, lista zaległych zadań i powiadomienia w MES dla jednoznacznie rozpoznanych kont.
- Codzienna kopia tabel produkcyjnych etapów 1–3 o 02:15 UTC, przechowywana 14 dni. Administrator może pobrać kopię i przywrócić brakujące rekordy. Istniejące rekordy pozostają bez zmian.

## Sprawdzenie
- 12 skryptów SQL z wycofaniem danych próbnych zakończyło się pomyślnie, w tym przepływ Bobina → Pakowanie → Klejenie, uprawnienia, publikacja planu, powiadomienie i przywrócenie usuniętego testowego zlecenia.
- Sprawdzono składnię plików JavaScript i testy automatyczne, w tym odczyt arkusza ODS oraz dane myRaben.
- Testy wykonano na projekcie testowym. Nie zweryfikowano ręcznie wyglądu każdego PDF ani wszystkich operacji w przeglądarce dla każdej roli.

## Decyzja o produkcji
Jeszcze nie. Aplikacja wskazuje projekt testowy. Kopie obejmują tylko tabele etapów 1–3, bez pełnego stanu Auth, Storage, dokumentów i pozostałych modułów. Przywracanie uzupełnia braki i nie cofa zmian istniejących rekordów.

Przed uruchomieniem należy przygotować oddzielny projekt firmowy, sprawdzić migracje i konfigurację, wykonać pełną kopię oraz próbę odtworzenia w odizolowanym środowisku. Następnie wykonać próbny import danych firmowych, uzgodnić liczby i bilanse, sprawdzić role i RLS oraz przejść cały proces na kontach testowych. Ustalić okno przełączenia i procedurę powrotu. Dopiero po akceptacji wyników przełączyć użytkowników.
