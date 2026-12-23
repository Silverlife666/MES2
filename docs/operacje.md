# Utrzymanie MES 2.0

1. Przed zmianami bazy wykonaj szyfrowaną kopię PostgreSQL i plików Storage. Przechowuj kopię na firmowym NAS i klucz odzyskiwania w osobnym menedżerze haseł.
2. Odtwarzaj kopię w odizolowanym środowisku. Pełne środowisko Supabase wymaga jego rozszerzeń, ról i usług Auth/Storage. Samo odtworzenie PostgreSQL nie odtwarza plików Storage.
3. Porównaj liczby rekordów, salda WIP i dostępność plików. Sprawdź logowanie każdej roli.
4. W razie awarii wstrzymaj zapisy, zachowaj nowe rekordy i uzgodnij je przed przywróceniem. Pełne nadpisanie bazy może utracić dane zapisane po kopii.
5. Po przejściu na 2.0 wyłącz możliwość nowych zapisów w 1.0 organizacyjnie i technicznie po sprawdzeniu zależności. Zachowaj stare repozytoria i kopie do odczytu. Powrót wymaga uzgodnienia danych powstałych w 2.0.