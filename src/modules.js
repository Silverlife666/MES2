export const modules = [
  { id: 'bobina', name: 'Bobina', description: 'Etap 1 · rozliczenie produkcji bobin', group: 'Proces produkcji · 1 → 2 → 3', icon: '01' },
  { id: 'pakowanie', name: 'Pakowanie', description: 'Etap 2 · ewidencja pakowania', group: 'Proces produkcji · 1 → 2 → 3', icon: '02' },
  { id: 'klejenie', name: 'Klejenie', description: 'Etap 3 · statystyka końcowa i rozliczenia', group: 'Proces produkcji · 1 → 2 → 3', icon: '03' },
  { id: 'hala', name: 'Hala', description: 'Wspólny podgląd produkcji, WIP i magazynu', group: 'Podsumowanie produkcji', icon: '▦' },
  { id: 'karta', name: 'Karta pracy', description: 'Oddzielna strefa kart i rozliczeń pracy', group: 'Pozostałe obszary pracy', icon: '04' },
  { id: 'atm', name: 'ATM · Cięcie stosów', description: 'Oddzielny moduł cięcia stosów', group: 'Pozostałe obszary pracy', icon: '✂' },
  { id: 'harmonogram', name: 'Plan produkcji', description: 'Harmonogram i powiadomienia', group: 'Planowanie', icon: '◷' },
  { id: 'dostawy', name: 'Harmonogram - Biuro', description: 'Zadania, dostawy i terminy biurowe', group: 'Planowanie', icon: '⇄' },
  { id: 'packing-list', name: 'Packing List', description: 'Dokumenty i archiwum wysyłek', group: 'Dokumenty', icon: '▤' },
  { id: 'zamowienia', name: 'Zamówienia do drukarni', description: 'Przygotowywanie zamówień do drukarni', group: 'Dokumenty', icon: '▣' },
  { id: 'tds', name: 'TDS', description: 'Generator kart technicznych', group: 'Dokumenty', icon: '▧' },
  { id: 'ppwr', name: 'PPWR', description: 'Dokumentacja i deklaracje', group: 'Dokumenty', icon: '▱' },
  { id: 'e-order', name: 'E-Order', description: 'Elektroniczne potwierdzenia zamówień', group: 'Dokumenty', icon: '▧' },
  { id: 'box-paleta', name: 'Box Paleta', description: 'Generator kartonów i układu paletowego', group: 'Narzędzia', icon: '▦' },
  { id: 'calc-swm', name: 'Calc SWM', description: 'Kalkulator długości i inwentaryzacja bobin', group: 'Narzędzia', icon: '∑' },
  { id: 'zapotrzebowanie', name: 'Zapotrzebowanie', description: 'Stany, zamówienia i wyliczanie braków', group: 'Planowanie', icon: '▤' },
];

export const permissionLabels = { read: 'Podgląd', create: 'Dodawanie', update: 'Edycja', delete: 'Usuwanie' };
