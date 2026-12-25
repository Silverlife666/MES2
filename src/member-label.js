const accountLabels = new Map([
  ['szubertxxx@gmail.com', 'Adrian'],
  ['aneta@emburn.pl', 'Aneta'],
  ['bozena@emburn.pl', 'Bożena'],
  ['jola@emburn.pl', 'Jolanta'],
  ['jolanta@emburn.pl', 'Jolanta'],
  ['kamila@emburn.pl', 'Kamila'],
  ['klaudia@emburn.pl', 'Klaudia'],
  ['oliwia@emburn.pl', 'Oliwia'],
  ['paulna@emburn.pl', 'Paulina'],
  ['operator@emburn.pl', 'Operator'],
  ['julia@emburn.pl', 'Julia'],
  ['maja@emburn.pl', 'Maja'],
  ['kasia@emburn.pl', 'Kasia'],
  ['biuro@emburn.pl', 'Biuro'],
  ['info@emburn.pl', 'Info'],
]);

export function displayEmployeeName(value) {
  if (typeof value !== 'string') return value ?? '';
  const trimmed = value.trim();
  return accountLabels.get(trimmed.toLocaleLowerCase('en-US')) || trimmed;
}
