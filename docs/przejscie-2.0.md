# Przejście na MES 2.0

## Stan przejścia

Strony GitHub Pages starszych modułów MES 1.0 wyłączono. W bazie odebrano klientom anon i authenticated prawa zapisu do wskazanych tabel 1.0 oraz wykonywania starszych funkcji zapisu. Dane zachowano. Dostęp do starszych plików w Storage wymaga osobnego przeglądu integracji. Wyłączono zadania mes-backup-daily i weekly-report-hourly. Kopie i wysyłka push MES 2.0 pozostają aktywne. Dawne raporty tygodniowe nie są wysyłane przez MES 2.0.

Migracje 055 i 056 dokumentują zmiany. Przed zmianami zapisano ustawienia stron, uprawnienia SQL i stan harmonogramów w prywatnym katalogu kopii. Przywracanie uprawnień wymaga przeglądu aktualnego stanu i wykonania zapisanych poleceń przez administratora. Przywrócenie stron wymaga ponownego włączenia Pages. Zadania można włączyć przez cron.alter_job po sprawdzeniu ich celu. Przed powrotem do 1.0 uzgodnij nowe dane z 2.0. Systemy nie synchronizują wszystkich wpisów automatycznie.

## Sprawdzenie kopii

Odtworzono logiczną kopię bazy w odizolowanym środowisku Supabase. Odtwarzanie zakończyło się bez błędów. Zweryfikowano obecność tabel public, auth i 410 metadanych Storage. Osobno sprawdzono sumy kontrolne 410 plików kopii Storage. Nie przeprowadzono ponownego wgrania plików Storage ani testu logowania na odtworzonym Auth. Odtworzenie pomijało właścicieli i uprawnienia obiektów. Przed pełnym odtworzeniem należy zweryfikować te elementy na środowisku testowym.

## Stabilizacja

Zalecane jest monitorowanie MES 2.0 przez 7–30 dni. Kontroluj błędy logowania, zapisy, przepływ etapów, kopie i uprawnienia. Pozostawienie źródeł 1.0 ułatwia analizę historyczną i awaryjne odtworzenie. Powrót wymaga uzgodnienia danych powstałych po przejściu. Natychmiastowa archiwizacja ogranicza przypadkowe zmiany, lecz utrudnia szybkie poprawki starszego systemu. Archiwizację repozytoriów wykonaj po decyzji właściciela i potwierdzeniu stabilności.

## Urządzenia

Instalacja, konfiguracja i aktualizacje Windows, Android oraz iPhone PWA są opisane w [platformy.md](platformy.md). Interfejs aktualizuje się po publikacji strony. Zmiany programu Windows lub Android wymagają nowego instalatora lub podpisanego APK. Klucz podpisujący Androida i jego hasło przechowuj osobno w zabezpieczonej kopii. Utrata klucza uniemożliwia aktualizację istniejącej instalacji tym samym identyfikatorem.
