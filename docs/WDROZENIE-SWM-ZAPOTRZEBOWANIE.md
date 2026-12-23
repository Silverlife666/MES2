# Calc SWM, Zapotrzebowanie i MES 3.0

## Zakres

- Calc SWM udostępnia kalkulator średnicy, kalibracje, inwentaryzację, podsumowanie, JSON i raport.
- Zapotrzebowanie obejmuje stany, zamówienia klienta, wyliczenie braków, przypisania i archiwum.
- Web i Android korzystają z tych samych modułów webowych i uprawnień.
- Windows 3.0 ma powłokę WinUI 3, natywne nowe moduły oraz osadzone widoki pozostałych modułów MES 2.0 przez WebView2.
- Funkcje dodatkowych plików Python w katalogu Zapotrzebowanie dotyczą także dokumentów produkcyjnych i zamówień. Wymagają osobnego porównania z istniejącymi modułami TDS i Zamówienia.

## Kolejność wdrożenia

1. Wykonaj aktualną kopię bazy firmowej i sprawdź jej odtworzenie w odizolowanym środowisku.
2. Przetestuj migrację `backend/production-migrations/059-swm-zapotrzebowanie.sql` na kopii. Migracja tworzy tabele, funkcje i prawa. Wymaga ustawień zatwierdzających projekt firmowy w sesji SQL.
3. Po akceptacji wyniku zastosuj migrację w projekcie firmowym zgodnie z procedurą wdrożenia.
4. Umieść podpisane APK 2.0.22 w prywatnym zasobniku `mes2-desktop-releases` pod ścieżką `android/18/Emburn-MES2-Android.apk`. Zweryfikuj rozmiar i SHA-256 z `release.json`.
5. Opublikuj pliki webowe wraz z `release.json` po udanym teście migracji i udostępnieniu APK. Android otwiera tę samą aplikację po adresie firmowym.
6. Zainstaluj MES 3.0 z pakietu Windows, uruchamiając `Install-MES3.ps1` z rozpakowanego pakietu. Wymagany jest WebView2 Runtime.
7. W Administracji sprawdź prawa nowych modułów. Zaimportuj dane JSON po wykonaniu kopii aktualnych danych modułu.
8. Sprawdź zapis z weba i Windows oraz odczyt na Androidzie. Sprawdź konflikt równoczesnej edycji, PDF i uprawnienia operatora.

## Aktualizacje Windows

Instalator kopiuje aplikację do `%LOCALAPPDATA%\Programs\EmburnMES3` i tworzy skrót na pulpicie.
Zainstalowana aplikacja sprawdza manifest `desktop3-release.json` w kanale webowym.
Po potwierdzeniu pobiera archiwum, sprawdza SHA-256 i uruchamia pomocnika aktualizacji. Pomocnik zapisuje kopię nadpisywanych plików i próbuje je przywrócić w razie błędu.
Przy publikacji kolejnej wersji najpierw umieść archiwum w ścieżce wskazanej w manifeście, a następnie opublikuj manifest.
Samodzielnie uruchomiona kopia z katalogu roboczego nie jest automatycznie nadpisywana.

## Testy

`node --test tests/workspace.test.js` sprawdza obliczenia i import.
Testy SQL w `tests/workspace-db-*.sql` wymagają odizolowanej bazy PostgreSQL.
Testy SQL i kompilacja aplikacji nie zastępują testu logowania i zapisu na firmowym Supabase.

Budowa Androida z FCM wymaga lokalnego pliku `platform/android/app/google-services.json` oraz istniejącego klucza podpisującego. Plik konfiguracyjny Firebase i klucz podpisujący nie są dołączone do repozytorium.
