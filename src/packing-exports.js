export const myRabenHeaders = [
  'Referencja klienta',
  'Data załadunku',
  'Data dostawy',
  'Odbiorca – nazwa',
  'Kraj',
  'Kod pocztowy',
  'Miasto',
  'Adres',
  'Osoba kontaktowa',
  'Telefon',
  'Opis towaru',
  'Liczba palet',
  'Liczba kartonów',
  'Masa brutto [kg]',
  'Objętość [m³]',
  'Uwagi',
];
export function myRabenRow(d, s) {
  const phone = String(d.recipient_phone || '').trim();
  return [
    d.number,
    d.sent_at || d.created_at,
    d.planned_delivery,
    d.recipient,
    String(d.recipient_country || 'PL')
      .trim()
      .toUpperCase(),
    d.recipient_zip,
    d.recipient_city,
    d.recipient_address,
    d.recipient_contact,
    phone,
    d.items?.[0]?.Produkt ? d.items[0].Produkt + (d.items.length > 1 ? ' i inne' : '') : '',
    s.pallets,
    s.cartons,
    s.grossCartons + s.tare,
    '',
    'Packing List ' + d.number + (d.delivery_place ? ' | ' + d.delivery_place : ''),
  ].map((v) => v ?? '');
}
