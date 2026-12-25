# Importy i testy MES 2.0

Wersja adresow modulow jest ustawiona jako mesImportVersion w package.json.
Przed przygotowaniem kolejnego wydania zwieksz te wartosc i uruchom:

    npm run imports:write
    npm run verify

Pierwsze polecenie aktualizuje adresy importow, adres glownego modulu oraz nazwe
pamieci podrecznej i wersje w service workerze. Drugie sprawdza zgodnosc adresow,
laczenie modulow, testy jednostkowe i formatowanie. Zmiany nalezy zapisac w repozytorium.

Test grafu modulow korzysta z eksperymentalnego API Node.js. Nie uruchamia kodu
aplikacji ani nie laczy sie z baza.
