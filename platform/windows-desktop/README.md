# MES 2.0 Desktop Windows

Program WinForms x64 osadza interfejs w WebView2 Runtime. Pliki interfejsu są częścią instalatora. Dane i sesja pochodzą z firmowego Supabase.

Po zalogowaniu aplikacja sprawdza co godzinę manifest release.json. Gdy dostępna jest nowsza wersja, pobiera instalator z prywatnego zasobnika mes2-desktop-releases. Dostęp wymaga aktywnego konta MES. Rozmiar i SHA-256 są sprawdzane przed pokazaniem przycisku instalacji oraz przed uruchomieniem instalatora. Użytkownik zatwierdza instalację i powinien wcześniej zapisać formularze.

## Budowanie

Wymagane są Windows x64, Python 3, kompilator .NET Framework oraz pakiet Microsoft.Web.WebView2 1.0.4402.50 z NuGet. Rozpakuj pakiet i ustaw WEBVIEW2_SDK_DIR na katalog zawierający lib i runtimes. Uruchom python platform/windows-desktop/build.py. Wyniki trafiają do dist lub katalogu MES2_DESKTOP_OUTPUT.

## Wydanie aktualizacji

1. Zwiększ windowsVersion w release.json i przygotuj instalator. Zbuduj go z tego samego wydania źródeł.
2. Prześlij instalator z uprawnieniami administratora do prywatnego zasobnika mes2-desktop-releases pod ścieżką windows/WERSJA/Emburn-MES2-Desktop-Setup.exe.
3. Zweryfikuj pobranie i SHA-256. Uzupełnij windowsPackage w release.json o version, path, sha256 i size w bajtach.
4. Opublikuj manifest i interfejs. Sprawdź aktualizację na osobnym komputerze z aktywnym kontem MES.

Instalator nie jest podpisany certyfikatem Authenticode. SHA-256 sprawdza zgodność z manifestem. Przed dystrybucją firmową zalecany jest podpis certyfikatem organizacji.
