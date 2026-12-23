# Emburn MES Desktop 3.0

Powłoka, logowanie, nawigacja oraz Calc SWM i Zapotrzebowanie korzystają z WinUI 3.
Pozostałe moduły są wyświetlane wewnątrz aplikacji przez WebView2 z dołączonych plików MES 2.0.
Sesja jest przekazywana wyłącznie do lokalnego, zaufanego widoku. Wymagany jest WebView2 Runtime.

Budowa na Windows z .NET 8 SDK

```powershell
dotnet publish platform/winui/Emburn.Mes.Desktop.csproj -c Release -p:Platform=x64 -o dist/winui3
```

Uruchom `Emburn.MES.Desktop.exe` z katalogu wynikowego. Zachowaj wszystkie pliki katalogu.
Nowe moduły wymagają migracji 059 w projekcie firmowym. Migracja jest przygotowana do osobnego zatwierdzenia.
