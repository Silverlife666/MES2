# Porównanie funkcji MES 2.0 z wersją 1.0 — 22.12.2026

## Wniosek

Podstawowe moduły są obecne. Pełnej zgodności funkcji z 1.0 nie potwierdzam. Porównanie kodu ujawniło poniższe różnice. To przegląd źródeł i automatycznych kontroli, bez pełnego testu każdego formularza i pliku w zalogowanej przeglądarce.

## Różnice wymagające decyzji lub uzupełnienia

| Priorytet | Moduł | Wersja 1.0 | Stan 2.0 / zalecenie |
| --- | --- | --- | --- |
| Wysoki | Klejenie | Pełny raport końcowy jednego zlecenia z historią Rolsiarki, Pakowania i Klejenia | Raport PDF Klejenia zawiera bilans i historię Klejenia. Brak osobnego pełnego raportu ścieżki zlecenia. Uzupełnić. |
| Wysoki | Plan produkcji | Powiadomienia o zmianie przypisania przez funkcję serwerową | Plan i przeciąganie są obecne. Nie znaleziono odpowiednika wysyłania powiadomień. Ustalić kanał i odtworzyć wysyłkę. |
| Wysoki | Zamówienia / Karta pracy | Przekazanie pozycji tworzy kartę w module zamówień | W 2.0 przycisk tworzy kartę wewnątrz zamówienia. Nie znaleziono zapisu tej karty do centralnego modułu Karta pracy. Uzupełnić, jeżeli ma być wspólna. |
| Średni | Packing List | Eksport myRaben XLSX oraz ODS | W 2.0 są PDF, etykiety, XLSX, CSV i XML. Brak eksportu myRaben i ODS. |
| Średni | Harmonogram Biuro | Przypomnienia o zaległych zadaniach przy logowaniu; pobieranie dostaw z Packing List | W 2.0 widać status zaległości i import pliku archiwum. Nie znaleziono ekranu przypomnień przy logowaniu ani bezpośredniego pobierania dostaw ze wspólnej bazy. |
| Średni | Bobina / Pakowanie / Klejenie | Kopie zapasowe z wyborem kopii i przywracaniem w chmurze | 2.0 ma import i eksport JSON. Nie znaleziono odpowiednika listy automatycznych kopii z przywracaniem w punkcie czasu. Ustalić wspólną politykę kopii i odtwarzania. |

## Przegląd modułów

| Moduł | Wynik porównania |
| --- | --- |
| Bobina | Zlecenia, plan, wpisy, resztki, zmiany, magazyn, kalkulator, podsumowanie, korekty, raporty i import są obecne. Reguły numerowania i salda mają testy bazy. Kopie chmurowe jak wyżej. |
| Pakowanie | Wpisy, zlecenia, WIP, korekty, raporty, konfiguracja i import są obecne. Kontrola przepływu bazy przeszła. Kopie chmurowe jak wyżej. |
| Klejenie | Wpisy, bilans, odpady, korekty, raporty i import są obecne. Brakuje pełnego raportu ścieżki zlecenia. |
| Hala | Podgląd etapów, magazyn i liczenie WIP są obecne. Salda sprawdzone w próbie przepływu bazy. |
| Karta pracy | Wpisy, kalendarz, podsumowanie, statystyki, PDF i dziennik mają odpowiedniki. Pełną zgodność układu PDF należy sprawdzić na wydrukach. Rola moderatora została celowo wyłączona. |
| ATM | Wpisy, przezbrojenia, filtry, raporty, kalkulator i import są obecne. Raporty wymagają porównania wynikowych PDF na tych samych danych. |
| Plan produkcji | Harmonogram, przypisania, osoby i PDF są obecne. Powiadomienia do uzupełnienia. |
| Harmonogram Biuro | Widoki, zadania, osoby, PDF i import z pliku są obecne. Różnice opisano wyżej. |
| Packing List | Dokument, pozycje, palety, etykiety, słownik, archiwum i reklamacje są obecne. Brak myRaben i ODS. |
| Zamówienia do drukarni | Formularz, podgląd, słownik, archiwum i wewnętrzna karta są obecne. Brak potwierdzonego przekazania do centralnej Karty pracy. |
| TDS | Formularz, szablony, słownik, archiwum i PDF mają odpowiedniki. Porównać PDF i obrazy na tych samych danych. |
| PPWR | Rejestr komponentów, szablony, zdjęcia, diagram, deklaracja, specyfikacja i archiwum pochodzą z mechanizmu 1.0. Zapis przeniesiono do bazy testowej. Zdjęcia i wydruki wymagają próby w przeglądarce. |
| Administracja | Wspólne konta i uprawnienia zastępują osobne logowania modułów. Zmiana jest zamierzona. |

## Źródła i ograniczenia

Porównano aktualne w chwili kontroli źródła repozytoriów Silverlife666. Wersje mogą się różnić od lokalnej kopii użytkownika.

- [Bobina](https://github.com/Silverlife666/Bobina/tree/93d6660), [Pakowanie](https://github.com/Silverlife666/pakowanie/tree/aeebe19), [Klejenie](https://github.com/Silverlife666/klejenie/tree/aae69fc), [Hala](https://github.com/Silverlife666/hala/tree/5b19fee)
- [Karta](https://github.com/Silverlife666/karta/tree/0b2bf1d), [ATM](https://github.com/Silverlife666/atm/tree/64b7ff3), [Harmonogram](https://github.com/Silverlife666/Harmonogram/tree/b0f5bad), [Biuro](https://github.com/Silverlife666/dostawyozadania/tree/77c423c)
- [Packing List](https://github.com/Silverlife666/packing/tree/bef1575), [Zamówienia](https://github.com/Silverlife666/zamowienia/tree/4356ef9), [TDS](https://github.com/Silverlife666/tds/tree/3a59b05), [PPWR](https://github.com/Silverlife666/PPWR/tree/332c1a8), [Panel MES](https://github.com/Silverlife666/mes/tree/d7838ea)

Osobne generatory E-Order i Karton i Paleta nie występują jako samodzielne moduły w menu MES 2.0. Ich ewentualne włączenie wymaga osobnego zakresu.

Kontrola składni wszystkich plików src oraz 9 testów JavaScript przeszły. Poprzedni raport kontroli bazy znajduje się w raporcie spójności. Porównanie kodu nie gwarantuje identycznego działania każdego przycisku, importu i wydruku. W tej kontroli nie zmieniano danych ani funkcji modułów.
