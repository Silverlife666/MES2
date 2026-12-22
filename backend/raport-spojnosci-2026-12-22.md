# Kontrola spójności MES 2.0 — 22.12.2026

Środowisko testowe Supabase. Testy zapisów wykonywano na tymczasowych kontach i rekordach w transakcjach wycofywanych. Bazy produkcyjnej nie użyto.

## Wynik

Przepływ Bobina → Pakowanie → Klejenie → Hala przeszedł próbę zapisu i odczytu. W przykładzie 100 wyprodukowanych, 60 spakowanych, 5 braków i 40 sklejonych dawało WIP 1 = 35 oraz WIP 2 = 20. Próba przekroczenia WIP 2 została odrzucona. Kontrola istniejących danych wykazała 56 zleceń z aktywnością i zero ujemnych sald WIP 1 i WIP 2.

## Moduły

| Moduł | Sprawdzono | Co dalej |
| --- | --- | --- |
| Bobina | 8 kontroli SQL historii, ról, korekt, importu, zmian i magazynu | Brak wykrytego błędu w tych kontrolach |
| Pakowanie | Zapis, saldo, limit WIP i edycja dla ról w SQL | Brak wykrytego błędu |
| Klejenie | Odczyt Pakowania, zapis i odmowa przekroczenia WIP w SQL | Brak wykrytego błędu |
| Hala | Zgodność sald z etapami w próbie przepływu | Brak wykrytego błędu |
| Karta pracy | Odczyt bazy dla trzech ról | Pełny przebieg formularza i PDF do testu ręcznego |
| ATM | Odczyt bazy dla trzech ról | Zapis i import w interfejsie do testu ręcznego |
| Plan produkcji | Odczyt bazy dla trzech ról | Edycja harmonogramu w interfejsie do testu ręcznego |
| Harmonogram Biuro | Odczyt administratora i właściciela, odmowa operatora | Edycja i PDF do testu ręcznego |
| Packing List | Odczyt administratora i właściciela, odmowa operatora | PDF, etykiety i import w interfejsie do testu ręcznego |
| Zamówienia | Odczyt administratora i właściciela, odmowa operatora | Zapis i przekazanie do Karty pracy do testu ręcznego |
| TDS | Odczyt administratora i właściciela, odmowa operatora | PDF i archiwum do testu ręcznego |
| PPWR | Odczyt ról, zapis i konflikt wersji w SQL | Poprawiono przekazywanie wersji istniejącego dokumentu przy zapisie w przeglądarce; zdjęcia i PDF do testu ręcznego |
| Administracja | Testy automatyczne wspólnej sesji i ponawiania po 401 | Zaproszenia i zmiana kont w interfejsie do testu ręcznego |

Odmowy w tabeli dotyczą domyślnych uprawnień kont testowych. Indywidualne uprawnienia mogą zmieniać wynik. Dla Bobiny sprawdzono znacznik odświeżania oraz osobne operacje SQL.

## Poprawki

- PPWR zachowuje wersję pobraną z bazy i przekazuje ją przy zapisie. Wcześniej kolejna edycja istniejących danych mogła zostać odrzucona jako konflikt.
- Test Pakowania otrzymał adres e-mail konta tymczasowego zgodnie z regułą przypisywania wpisu zalogowanemu użytkownikowi. Po poprawce test przeszedł.

## Granice weryfikacji

Zaliczono 9 testów JavaScript, 8 kontroli SQL Bobiny, kontrolę SQL Pakowania, próbę przepływu, odczyty modułów dla ról oraz zapis PPWR z kontrolą konfliktu. Nie wykonano pełnych testów zalogowanego interfejsu wszystkich modułów, pobierania PDF ani przesyłania zdjęć z przeglądarki. Te elementy pozostają do sprawdzenia ręcznie. Wyniki nie stanowią potwierdzenia gotowości bazy produkcyjnej.

## Uwaga dotycząca uprawnień

Zapis inwentaryzacji Hali jest chroniony dostępem do Hali. Jeżeli podgląd ma być oddzielony od prawa liczenia, warto dodać osobne uprawnienie do inwentaryzacji w administracji i na serwerze.
