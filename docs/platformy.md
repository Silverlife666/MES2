# Instalacja i aktualizacje MES 2.0

## Windows

Uruchom `Emburn-MES2-Setup.exe`. Instalator tworzy skróty w menu Start i na pulpicie bieżącego użytkownika. Wymaga Microsoft Edge. Aplikacja otwiera MES w osobnym oknie Edge z profilem użytkownika w LocalAppData.

Aktualizacje interfejsu pojawiają się po publikacji strony. Zapisz formularze i wybierz odświeżenie. Dane firmowe pozostają w Supabase, a profil zachowuje sesję. Aktualizacja samego programu uruchamiającego wymaga ponownego uruchomienia instalatora. Zastępuje on plik programu i zachowuje profil.

## Android

Przenieś podpisany plik APK z firmowego NAS na telefon. Zezwól wybranej aplikacji na instalowanie nieznanych aplikacji, zainstaluj APK i wyłącz to zezwolenie. Zaloguj się swoim kontem MES.

Nowy APK z wyższym versionCode, podpisany tym samym kluczem, aktualizuje istniejącą aplikację po zatwierdzeniu przez użytkownika. Zachowuje dane aplikacji. Zwykłe zmiany interfejsu są pobierane ze strony przy następnym otwarciu.

## iPhone

Otwórz adres MES w Safari. W menu Udostępnij wybierz „Dodaj do ekranu początkowego”. Otwórz ikonę MES i zaloguj się. Aktualizacje interfejsu są pobierane z hostingu.

Powiadomienia push wymagają iOS 16.4 lub nowszego, aplikacji dodanej do ekranu początkowego i zgody użytkownika. W menu Push wybierz „Włącz powiadomienia push”. Powiadomienia dotyczą zmian przypisań harmonogramu.

## Powiadomienia

Push działa w przeglądarkach obsługujących Web Push i w zainstalowanej PWA. Android WebView nie udostępnia Web Push. Aby otrzymywać push na Androidzie, użyj PWA w obsługiwanej przeglądarce. Powiadomienia w samej aplikacji są dostępne po zalogowaniu.

## Wydawanie kolejnej wersji

1. Zmień wersję w release.json, src/releases.js i nazwę pamięci podręcznej w sw.js. Zaktualizuj opis zmian.
2. Uruchom testy i opublikuj interfejs. Aplikacje pobiorą zmiany z hostingu. Użytkownik może odświeżyć widok po zapisaniu formularzy.
3. Gdy zmienił się kod natywny Androida, zwiększ versionCode i versionName w platform/android/app/build.gradle. Zbuduj APK tym samym kluczem podpisującym. Rozprowadź go przez firmowy NAS.
4. Gdy zmienił się program Windows, uruchom platform/windows/build.ps1 i udostępnij nowy instalator. Zwykła aktualizacja interfejsu tego nie wymaga.

## Budowanie

Android wymaga JDK 21, Android SDK 36 oraz klucza podpisującego. Ustaw MES_KEYSTORE na ścieżkę klucza i MES_KEY_PASSWORD w bezpiecznej sesji, następnie uruchom platform/android/build-release.ps1. Klucz i hasło przechowuj osobno poza repozytorium i zabezpiecz kopią.

Windows wymaga kompilatora .NET Framework 4 i PowerShell. Uruchom platform/windows/build.ps1. Wyniki znajdziesz w platform/windows/dist.
