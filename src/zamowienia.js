import { warnOptional } from './error-feedback.js';
import { sharedSession } from './shared-session.js?v=login-1';
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=firmowe-20261223-18';
import {
  openDocumentStore,
  documentRecoveryMarkup,
} from './shared-document-store.js?v=firmowe-20261223-18';
const KEY = 'emburn-mes-2-demo-zamowienia-v1';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const num = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const fmt = (v) => num(v).toLocaleString('pl-PL');
const uid = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const today = () => {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
};
const STORE = {
  products: ['Booklet bibułek', 'Box rolls', 'Filtry', 'Display'],
  criteria: ['—', 'King Size Slim', '1 i ¼'],
  dimensions: [
    '—',
    'Emburn (53x20)',
    'BS_Style (49x22)',
    'King Size (108x25)',
    '1 i ¼ (76 × 43)',
    '60x18',
    '57x23',
    'Ritual 53x18',
    '54x25',
    '53x20',
  ],
  colors: [
    'Biały',
    'Eko',
    'Czarny',
    '3 kolor',
    'Niebieski',
    'Różowy',
    'Oliwkowy',
    'Fioletowy',
    'Inny',
  ],
  boxColors: [
    'Biały 12,5 gsm',
    'Biały 14 gsm',
    'Unbleached',
    'Hemp',
    'Różowy',
    'Niebieski',
    'Zielony',
    'Inny',
    'Sekwencja Pink/Blue/Pink',
  ],
  print: ['Offset Biały', 'Offset Druk', 'Cyfra Druk', 'Brak', 'Stock_Sklep'],
  ordersClients: ['Sklep', 'SAS BRP'],
  printers: [],
  priority: ['normalny', 'wysoki', 'pilny'],
  status: ['robocze', 'do akceptacji', 'zatwierdzone'],
  grammage: ['12,5 gsm', '14 gsm', 'Czeski 14 gsm', 'Inna'],
  sides: [
    'Brak zadruku',
    'Dwustronnie – całość (C1, C2, C3, C4)',
    'Zewnątrz – pełen przód i tył (C1 + C4)',
    'Wewnątrz – pełen przód i tył (C2 + C3)',
    'Jednostronnie (C1)',
    'Jednostronnie (C2)',
    'Obustronnie (C1 + C2)',
  ],
  colorspace: ['CMYK', 'Pantone', 'HKS', 'Multicolor', 'RGB', 'Brak', 'Pantone PMS 2132'],
  press: ['—', 'Offset', 'Cyfra', 'Flexo', 'Offset + Pantone', 'Inne'],
  varnish: [
    'brak',
    'błysk lakier',
    'mat lakier',
    'soft lakier',
    'błysk folia',
    'mat folia',
    'soft folia',
    'Folia Anti-Scratch',
    'Hotstamping',
    'UV wybiórczy',
    'UV puchnący',
    'Holo',
  ],
  foil: [
    'Nie',
    'Tak',
    'Tak – Zewnątrz + Wewnątrz',
    'Tak – Zewnątrz',
    'Tak – Wewnątrz',
    'Tak – Awers',
    'Tak – Rewers',
    'Tak – Awers + Rewers',
  ],
  perforation: ['Brak', '1', '2', '3', '4', '5', '3+1'],
  yesno: ['Nie', 'Tak'],
  displaySides: ['1/0', '2/0', '3/0', '4/0', 'Inne'],
};
const defaults = () => ({
  id: uid(),
  head: {
    number: `ZD/${new Date().getFullYear()}/001`,
    priority: 'normalny',
    status: 'robocze',
    version: 'v1',
    change_reason: '',
    delivery_date: '',
    issued_by: '',
    approved_by: '',
  },
  printer: { company: '', name: '', email: '', address: '' },
  buyer: {
    company: 'Emburn Tobacco s.c.',
    address: 'Myśliwska 100, 42-400 Zawiercie, PL',
    id: 'NIP 649-222-19-15 · info@emburn.pl',
  },
  positions: [newPosition()],
  saved_at: '',
});
function newPosition() {
  return {
    id: uid(),
    data: {
      internal_no: 'KSS Rolling Papers',
      file_ref: '',
      product_type: 'Booklet bibułek',
      product_name: 'KSS Rolling Papers',
      other_criteria: '—',
      dimensions: '—',
      filter_color: 'Biały',
      custom_filter_color: '',
      box_paper_color: 'Biały 12,5 gsm',
      print_type: 'Offset Biały',
      order_channel: '',
      lot_number: '',
      qty_net: '',
      qty_buffer: 0,
      qty_production: 0,
      qty_shipping: 0,
      qty_box: 0,
      qty_cover: 0,
      qty_display: 0,
      qty_display_pieces: 50,
      qty_carton: 1200,
      qty_cartons_palette: 10,
      qty_displays_palette: 240,
      sku: '',
      ean_product: '',
      ean_display: '',
      ean_mastercase: '',
      artwork_number: '',
      artwork_version: '',
      artwork_link: '',
      perf_count: 'Brak',
      add_perf: 'Nie',
      sheets_count: '-',
      pack_display: '-',
      pack_carton: '-',
      carton_print: 'Nie',
      dsp_type: 'Offset Biały',
      dsp_gram: '12,5 gsm',
      dsp_zadruk: '1/0',
      dsp_rozb: 'CMYK',
      dsp_lakier: 'brak',
      dsp_wyk: '578',
      dsp_lakierowanie: 'Nie',
      other_notes: 'Papier powierzony na bletki',
      ...Object.fromEntries(
        ['ok', 'br', 'bl', 'af'].flatMap((p) => [
          [`${p}_gram`, '12,5 gsm'],
          [`${p}_${p === 'ok' ? 'print' : 'zadruk'}`, 'Brak zadruku'],
          [`${p}_rozb`, 'CMYK'],
          [`${p}_druk`, 'Offset Biały'],
          [`${p}_lakier`, 'brak'],
          [`${p}_${p === 'ok' ? 'awers' : 'front'}`, 'Nie'],
          [`${p}_${p === 'ok' ? 'rewers' : 'tyl'}`, 'Nie'],
          [`${p}_wyk`, p === 'ok' ? '-' : '594'],
        ]),
      ),
    },
  };
}
function normalize(raw) {
  const base = defaults();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    head: { ...base.head, ...raw.head },
    printer: { ...base.printer, ...raw.printer },
    buyer: { ...base.buyer, ...raw.buyer },
    ws: raw.ws
      ? {
          meta: raw.ws.meta || {},
          items: (raw.ws.items || []).map((it) => ({
            ...it,
            product_name: it.product_name || it.data?.product_name || '',
            lot_number: it.lot_number || it.data?.lot_number || '',
            production_planned:
              it.production_planned ?? it.data?.production_planned ?? it.data?.qty_production ?? 0,
            production_made: it.production_made ?? it.data?.production_made ?? 0,
            production_waste: it.production_waste ?? it.data?.production_waste ?? 0,
            waste_reason: it.waste_reason || it.data?.waste_reason || '',
            invoice_status: it.invoice_status || it.data?.invoice_status || 'Brak',
          })),
        }
      : null,
    positions:
      Array.isArray(raw.positions) && raw.positions.length
        ? raw.positions.map((p) => ({
            id: p.id || uid(),
            attachments: Array.isArray(p.attachments) ? p.attachments : [],
            data: { ...newPosition().data, ...(p.data || p.v || p) },
          }))
        : [newPosition()],
  };
}
const sections = [
  [
    'info',
    'Informacje ogólne',
    [
      ['internal_no', 'Numer wewnętrzny'],
      ['file_ref', 'Dotyczy pliku'],
    ],
  ],
  [
    'mat',
    'Parametry podstawowe i materiały',
    [
      ['product_type', 'Produkt', 'select', 'products'],
      ['product_name', 'Nazwa produktu *'],
      ['other_criteria', 'Inne kryteria', 'select', 'criteria'],
      ['dimensions', 'Rozmiar / typ filtra', 'select', 'dimensions'],
      ['filter_color', 'Kolor filtra', 'select', 'colors'],
      ['custom_filter_color', 'Kolor (jeśli „Inny”)'],
      ['box_paper_color', 'Kolor papieru w boxie', 'select', 'boxColors'],
      ['print_type', 'Druk', 'select', 'print'],
      ['order_channel', 'Zamówienie / klient', 'select', 'ordersClients'],
    ],
  ],
  [
    'qty',
    'Ilości zamówienia',
    [
      ['lot_number', 'Numer partii / LOT'],
      ['qty_net', 'Ilość netto *', 'number'],
      ['qty_buffer', 'Zapas [szt.]', 'number'],
      ['qty_production', 'Ilość do produkcji (0 = netto + zapas)', 'number'],
      ['qty_shipping', 'Ilość do wysyłki (0 = netto)', 'number'],
      ['qty_box', 'Ilość box', 'number'],
      ['qty_cover', 'Ilość cover', 'number'],
      ['qty_display', 'Ilość display', 'number'],
    ],
  ],
  [
    'pack',
    'Pakowanie i identyfikacja',
    [
      ['qty_display_pieces', 'Sztuk w display', 'number'],
      ['qty_carton', 'Sztuk w kartonie zbiorczym', 'number'],
      ['qty_cartons_palette', 'Kartonów na palecie', 'number'],
      ['qty_displays_palette', 'Displayów na palecie', 'number'],
      ['sku', 'SKU'],
      ['ean_product', 'EAN produktu'],
      ['ean_display', 'EAN displaya'],
      ['ean_mastercase', 'EAN Master Case'],
    ],
  ],
  [
    'art',
    'Projekt dla drukarni',
    [
      ['artwork_number', 'Numer projektu graficznego'],
      ['artwork_version', 'Wersja projektu'],
      ['artwork_link', 'Link do pliku źródłowego'],
    ],
  ],
  ...[
    ['ok', 'Okładka'],
    ['br', 'Box rolls'],
    ['bl', 'Bletka'],
    ['af', 'Arkusz filtra'],
  ].map(([id, label]) => [
    id,
    label,
    [
      [`${id}_gram`, 'Gramatura', 'select', 'grammage'],
      [`${id}_${id === 'ok' ? 'print' : 'zadruk'}`, 'Zadruk', 'select', 'sides'],
      [`${id}_rozb`, 'Rozbarwienie', 'select', 'colorspace'],
      [`${id}_druk`, 'Druk', 'select', 'press'],
      [`${id}_lakier`, 'Folia / lakier – rodzaj', 'select', 'varnish'],
      [
        `${id}_${id === 'ok' ? 'awers' : 'front'}`,
        'Foliowanie / lakierowanie awers',
        'select',
        'foil',
      ],
      [
        `${id}_${id === 'ok' ? 'rewers' : 'tyl'}`,
        'Foliowanie / lakierowanie rewers',
        'select',
        'foil',
      ],
      [`${id}_wyk`, 'Numer wykrojnika'],
    ],
  ]),
  [
    'add',
    'Dodatkowe informacje',
    [
      ['perf_count', 'Ilość perforacji', 'select', 'perforation'],
      ['add_perf', 'Dodatkowa perforacja pozioma', 'select', 'yesno'],
      ['sheets_count', 'Ilość listków'],
      ['pack_display', 'Ilość pakowana w display'],
      ['pack_carton', 'Ilość pakowana do kartonu zbiorczego'],
      ['carton_print', 'Nadruk na kartonie zbiorczym', 'select', 'yesno'],
    ],
  ],
  [
    'dsp',
    'Display – specyfikacja',
    [
      ['dsp_type', 'Display (rodzaj druku)', 'select', 'print'],
      ['dsp_gram', 'Gramatura', 'select', 'grammage'],
      ['dsp_zadruk', 'Zadruk', 'select', 'displaySides'],
      ['dsp_rozb', 'Rozbarwienie', 'select', 'colorspace'],
      ['dsp_lakier', 'Folia / lakier – rodzaj', 'select', 'varnish'],
      ['dsp_wyk', 'Numer wykrojnika'],
      ['dsp_lakierowanie', 'Foliowanie / lakierowanie', 'select', 'foil'],
    ],
  ],
  ['note', 'Inne istotne informacje', [['other_notes', 'Uwagi do zamówienia', 'textarea']]],
];

export async function mountZamowienia(root) {
  const token = uid();
  root.dataset.ordersMount = token;
  const current = () =>
    root.isConnected &&
    root.dataset.ordersMount === token &&
    location.hash === '#/modul/zamowienia';
  const can = (k) => sharedSession.permissions.has('zamowienia.' + k);
  let state,
    doc,
    tab = 'form',
    posIndex = 0,
    flash = '',
    store,
    legacyAvailable = false;
  root.innerHTML = '<section class="panel">Pobieranie zamówień z bazy…</section>';
  try {
    store = await openDocumentStore(
      'zamowienia',
      root,
      current,
      () => ({
        draft: can('document.edit') ? doc : null,
        shared: { docs: state.docs, dict: state.dict },
      }),
      () => mountZamowienia(root),
    );
    if (!current()) return;
    const x = store.snapshot;
    state = { current: normalize(x.draft), docs: x.shared.docs, dict: x.shared.dict };
    doc = state.current;
    try {
      const old = JSON.parse(localStorage.getItem(KEY) || 'null');
      legacyAvailable = !!(old?.current || old?.docs?.length);
    } catch {
      warnOptional('zamowienia: opcjonalna operacja nie powiodła się.');
    }
  } catch (error) {
    if (current()) {
      root.innerHTML = `${moduleHeading('Zamówienia do drukarni', null, 'Dokumenty dla drukarni', 'DOKUMENTY · PRODUKCJA')}<section class="panel" role="alert">${esc(error.message)} <button class="button" id="orders-retry">Ponów</button></section>`;
      bindModuleLogout(root);
      root.querySelector('#orders-retry').onclick = () => mountZamowienia(root);
    }
    return;
  }
  const save = () => {
    state.current = doc;
    store.save();
  };
  const p = () => doc.positions[posIndex] || doc.positions[0];
  const options = (key) =>
    [...(state.dict[key] || []), ...(STORE[key] || [])].filter(
      (v, i, a) => v && a.indexOf(v) === i,
    );
  const select = (key, val) =>
    `<option value="${esc(val)}" selected>${esc(val || '—')}</option>` +
    options(key)
      .filter((x) => x !== val)
      .map((x) => `<option value="${esc(x)}">${esc(x)}</option>`)
      .join('');
  function field(row) {
    const [key, label, type = 'text', list] = row,
      v = p().data[key] ?? '';
    const cls = type === 'textarea' ? 'wide' : '';
    if (type === 'textarea')
      return `<label class="po-field ${cls}">${esc(label)}<textarea data-pos-field="${key}" rows="3">${esc(v)}</textarea></label>`;
    if (type === 'select')
      return `<label class="po-field">${esc(label)}<select data-pos-field="${key}">${select(list, v)}</select></label>`;
    return `<label class="po-field">${esc(label)}<input data-pos-field="${key}" type="${type === 'number' ? 'number' : 'text'}" ${type === 'number' ? 'min="0" step="any"' : ''} value="${esc(v)}"></label>`;
  }
  const headField = (label, key) =>
    ['priority', 'status'].includes(key)
      ? `<label class="po-field">${label}<select data-head="${key}">${select(key, doc.head[key])}</select></label>`
      : `<label class="po-field">${label}<input data-head="${key}" value="${esc(doc.head[key] || '')}" type="${key === 'delivery_date' ? 'date' : 'text'}"></label>`;
  function formView() {
    return `<section class="panel po-panel"><div class="po-section-title"><div><span class="eyebrow">ZAMÓWIENIE DO DRUKARNI</span><h2>Nagłówek zamówienia</h2><p>Uzupełnij dane dokumentu i odbiorcy. Wszystkie pola formularza znajdują się w tej zakładce.</p></div><button class="button" data-action="worksheet">Przekaż do Karty Pracy</button></div><div class="po-form-grid">${[
      ['Numer zamówienia', 'number'],
      ['Priorytet', 'priority'],
      ['Status', 'status'],
      ['Wersja', 'version'],
      ['Termin dostawy', 'delivery_date'],
      ['Wystawił', 'issued_by'],
      ['Zatwierdził', 'approved_by'],
      ['Powód zmiany', 'change_reason'],
    ]
      .map(([l, k]) => headField(l, k))
      .join('')}</div><div class="po-two-col"><div><h3>Drukarnia</h3><div class="po-form-grid">${[
      ['Nazwa firmy', 'company'],
      ['Osoba kontaktowa', 'name'],
      ['E-mail', 'email'],
      ['Adres', 'address'],
    ]
      .map(
        ([l, k]) =>
          `<label class="po-field">${l}<input data-printer="${k}" value="${esc(doc.printer[k] || '')}"></label>`,
      )
      .join('')}</div></div><div><h3>Zamawiający</h3><div class="po-form-grid">${[
      ['Firma', 'company'],
      ['Adres', 'address'],
      ['NIP / kontakt', 'id'],
    ]
      .map(
        ([l, k]) =>
          `<label class="po-field">${l}<input data-buyer="${k}" value="${esc(doc.buyer[k] || '')}"></label>`,
      )
      .join(
        '',
      )}</div></div></div></section><section class="panel po-panel"><div class="po-section-title"><div><span class="eyebrow">POZYCJE</span><h2>Produkty i specyfikacja</h2><p>Każdy produkt ma osobny komplet parametrów, ilości i wymagań drukarskich.</p></div><button class="button" data-action="add-position">＋ Dodaj pozycję</button></div><div class="po-position-tabs">${doc.positions.map((x, i) => `<button class="button ${i === posIndex ? 'primary' : ''}" data-position="${i}">${esc(x.data.product_name || `Pozycja ${i + 1}`)}</button>${doc.positions.length > 1 ? `<button class="button po-remove" data-remove-position="${i}" title="Usuń pozycję">×</button>` : ''}`).join('')}</div>${sections.map(([id, title, rows]) => `<details class="po-section" open><summary>${esc(title)}</summary><div class="po-form-grid">${rows.map(field).join('')}</div></details>`).join('')}</section><section class="panel po-panel"><h2>Drukarnia i pliki</h2><p>Adres pliku źródłowego pozostaje w dokumentacji zamówienia. Możesz dołączyć pliki wraz z eksportem JSON.</p><label class="po-field">Załącznik do zamówienia<input type="file" data-attachment multiple accept=".pdf,.ai,.eps,.psd,.png,.jpg,.jpeg"></label><div class="po-attachment-list">${
      p()
        .attachments?.map(
          (x, i) =>
            `<span>${esc(x.name)} <button data-remove-attachment="${i}">Usuń</button></span>`,
        )
        .join('') || 'Brak załączników w tej pozycji.'
    }</div></section>`;
  }
  function worksheetView() {
    const ws = doc.ws;
    return !ws
      ? `<section class="panel po-panel"><span class="eyebrow">PRODUKCJA</span><h2>Karta Pracy</h2><p>Pozycje zamówienia można przekazać do karty. Dane planowane są uzupełniane z formularza, a wykonanie i odpady można dopisać poniżej.</p><button class="button primary" data-action="worksheet">Utwórz Kartę Pracy</button></section>`
      : `<section class="panel po-panel"><div class="po-section-title"><div><span class="eyebrow">KARTA PRACY · ${esc(ws.meta?.production_order_no || doc.head.number)}</span><h2>Pozycje produkcyjne</h2><p>Plan przeniesiony z zamówienia. Wykonanie, odpady i przyczyna są edytowane osobno.</p></div><button class="button" data-action="worksheet">Odśwież z zamówienia</button></div><div class="po-table-wrap"><table class="po-table"><thead><tr><th>Produkt</th><th>LOT</th><th>Plan</th><th>Wykonano</th><th>Odpady</th><th>Przyczyna odpadu</th><th>Status faktury</th></tr></thead><tbody>${ws.items.map((it, i) => `<tr><td>${esc(it.product_name)}</td><td>${esc(it.lot_number || '—')}</td><td>${fmt(it.production_planned)}</td><td><input type="number" min="0" data-ws="${i}" data-ws-key="production_made" value="${num(it.production_made)}"></td><td><input type="number" min="0" data-ws="${i}" data-ws-key="production_waste" value="${num(it.production_waste)}"></td><td><input data-ws="${i}" data-ws-key="waste_reason" value="${esc(it.waste_reason || '')}"></td><td><select data-ws="${i}" data-ws-key="invoice_status"><option ${it.invoice_status === 'Brak' ? 'selected' : ''}>Brak</option><option ${it.invoice_status === 'Wystawiona' ? 'selected' : ''}>Wystawiona</option></select></td></tr>`).join('')}</tbody></table></div><div class="po-worksheet-total"><b>Plan: ${fmt(ws.items.reduce((a, x) => a + num(x.production_planned), 0))} szt.</b><b>Wykonano: ${fmt(ws.items.reduce((a, x) => a + num(x.production_made), 0))} szt.</b><b>Odpady: ${fmt(ws.items.reduce((a, x) => a + num(x.production_waste), 0))} szt.</b></div></section>`;
  }
  function previewView() {
    return `<section class="panel po-preview-actions"><div><span class="eyebrow">PODGLĄD DOKUMENTU</span><h2>${esc(doc.head.number)}</h2><p>PDF pobierany jest jako osobny plik. Jego układ graficzny naśladuje ten podgląd.</p></div><div class="po-button-row"><button class="button" data-action="pdf">Pobierz PDF</button><button class="button" data-action="print">Drukuj podgląd</button></div></section><div class="po-paper"><header><div class="po-logo">EMBURN</div><div class="po-paper-head"><small>ZAMÓWIENIE DO DRUKARNI</small><h1>${esc(doc.head.number)}</h1><span>Utworzono: ${new Date().toLocaleDateString('pl-PL')} · Status: ${esc(doc.head.status || 'robocze')} · Priorytet: ${esc(doc.head.priority || 'normalny')}</span></div></header><div class="po-paper-parties"><div><b>ZAMAWIAJĄCY</b><strong>${esc(doc.buyer.company)}</strong><span>${esc(doc.buyer.address)}</span><span>${esc(doc.buyer.id)}</span></div><div><b>DRUKARNIA</b><strong>${esc(doc.printer.company || 'Nie wskazano')}</strong><span>${esc(doc.printer.name)}</span><span>${esc(doc.printer.email)}</span><span>${esc(doc.printer.address)}</span></div></div>${doc.positions
      .map(
        (x, i) =>
          `<section class="po-paper-item"><h2>${i + 1}. ${esc(x.data.product_name || 'Produkt')}</h2><div class="po-paper-meta"><span><b>Produkt:</b> ${esc(x.data.product_type)}</span><span><b>Numer wewnętrzny:</b> ${esc(x.data.internal_no)}</span><span><b>Plik:</b> ${esc(x.data.file_ref)}</span><span><b>Termin dostawy:</b> ${esc(doc.head.delivery_date)}</span></div>${sections
            .map(([id, title, rows]) => {
              const visible = rows.filter(([k]) => String(x.data[k] ?? '').trim() !== '');
              return visible.length
                ? `<h3>${esc(title)}</h3><table><tbody>${visible.map(([k, label]) => `<tr><th>${esc(label)}</th><td>${esc(x.data[k])}</td></tr>`).join('')}</tbody></table>`
                : '';
            })
            .join('')}</section>`,
      )
      .join(
        '',
      )}<div class="po-signatures"><div>Osoba zamawiająca: <b>${esc(doc.head.issued_by || '')}</b></div><div>Zatwierdził: <b>${esc(doc.head.approved_by || '')}</b></div></div><footer>Emburn MES 2.0 · dokument roboczy przechowywany lokalnie</footer></div>`;
  }
  function dictionaryView() {
    const labels = {
      products: 'Produkty',
      criteria: 'Inne kryteria',
      dimensions: 'Rozmiar / typ filtra',
      colors: 'Kolory filtrów',
      boxColors: 'Kolory papieru w boxie',
      print: 'Rodzaje druku',
      ordersClients: 'Klienci / kanały zamówień',
      grammage: 'Gramatury',
      sides: 'Zadruki / okładki',
      colorspace: 'Rozbarwienia',
      press: 'Kombinacje maszynowe',
      varnish: 'Lakiery / folie',
      foil: 'Opcje foliowania',
      perforation: 'Perforacje',
      yesno: 'Tak / Nie',
      displaySides: 'Zadruki display',
      printers: 'Drukarnie (nazwa | e-mail)',
      priority: 'Priorytety',
      status: 'Statusy dokumentu',
    };
    return `<section class="panel po-panel"><div class="po-section-title"><div><span class="eyebrow">USTAWIENIA</span><h2>Słowniki zamówień</h2><p>Wszystkie grupy wartości z pliku 1.0 są widoczne poniżej. Import dopisuje brakujące wpisy do każdej grupy.</p></div><div class="po-button-row"><label class="button po-file-button">Importuj słownik JSON<input type="file" data-dict-import accept="application/json,.json" hidden></label><button class="button" data-action="dict-export">Eksportuj słownik JSON</button></div></div>${Object.keys(
      labels,
    )
      .map(
        (k) =>
          `<div class="po-dict-row"><label>${esc(labels[k])}<input data-dict="${k}" value="${esc((state.dict[k] || []).join(', '))}" placeholder="${(STORE[k] || []).length ? esc(STORE[k].join(', ')) : 'Brak wartości'}"></label></div>`,
      )
      .join('')}</section>`;
  }
  function archiveView() {
    return `<section class="panel po-panel"><span class="eyebrow">DOKUMENTY W BAZIE</span><h2>Archiwum zamówień</h2><p>Dokumenty są dostępne we wspólnej bazie firmowej.</p><div class="po-table-wrap"><table class="po-table"><thead><tr><th>Numer</th><th>Drukarnia</th><th>Pozycje</th><th>Status</th><th>Zapisano</th><th></th></tr></thead><tbody>${state.docs.map((x, i) => `<tr><td>${esc(x.head?.number)}</td><td>${esc(x.printer?.company || '—')}</td><td>${x.positions?.length || 0}</td><td>${esc(x.head?.status || '')}</td><td>${esc(x.saved_at ? new Date(x.saved_at).toLocaleString('pl-PL') : '')}</td><td><button class="button" data-open-doc="${i}">Otwórz</button> <button class="button danger" data-delete-doc="${i}">Usuń</button></td></tr>`).join('') || '<tr><td colspan="6">Brak zapisanych zamówień.</td></tr>'}</tbody></table></div></section>`;
  }
  function render() {
    root.innerHTML = `${moduleHeading('Zamówienia do drukarni', null, 'Formularz zamówienia, podgląd dokumentu i archiwum', 'DOKUMENTY · PRODUKCJA')}<p data-document-status role="status"></p>${documentRecoveryMarkup}<nav class="card-tabs po-tabs">${[
      ['form', 'Formularz'],
      ['preview', 'Podgląd'],
      ['worksheet', 'Karta Pracy'],
      ['dict', 'Słownik'],
      ['archive', 'Archiwum'],
      ['transfer', 'Import / eksport'],
    ]
      .map(
        ([id, label]) =>
          `<button data-tab="${id}" class="${tab === id ? 'active' : ''}">${label}</button>`,
      )
      .join(
        '',
      )}</nav><section class="panel po-toolbar"><span><b>${esc(doc.head.number)}</b> · ${doc.positions.length} ${doc.positions.length === 1 ? 'pozycja' : 'pozycje'}</span><div class="po-button-row"><button class="button primary" data-action="save">Zapisz w archiwum</button><button class="button" data-action="new">Nowe zamówienie</button><button class="button" data-action="export">Pobierz kopię JSON</button></div></section><p class="po-flash" role="status">${esc(flash)}</p><div class="po-tab-content">${tab === 'form' ? formView() : tab === 'preview' ? previewView() : tab === 'worksheet' ? worksheetView() : tab === 'dict' ? dictionaryView() : tab === 'archive' ? archiveView() : `<section class="panel po-panel"><h2>Przenoszenie danych</h2><p>Eksport i import kopii modułu w formacie JSON. Import obsługuje też szkice i archiwum zapisane przez 1.0.</p><div class="po-button-row"><button class="button" data-action="export">Eksportuj JSON</button><label class="button po-file-button">Importuj JSON<input type="file" data-import accept="application/json,.json" hidden></label>${legacyAvailable && can('archive.manage') && can('dictionary.manage') && can('document.edit') ? `<button class="button" data-action="legacy">Przenieś dane z tej przeglądarki</button>` : ''}<button class="button danger" data-action="clear">Przywróć pusty szkic</button></div></section>`}</div>`;
    bindModuleLogout(root);
    bind();
    store.bind();
  }
  function bind() {
    const disable = (selector) =>
      root.querySelectorAll(selector).forEach((el) => {
        el.disabled = true;
        el.setAttribute('aria-disabled', 'true');
      });
    if (!can('document.edit'))
      disable(
        '[data-pos-field],[data-head],[data-printer],[data-buyer],[data-ws],[data-attachment],[data-remove-attachment],[data-remove-position],[data-action="new"],[data-action="add-position"],[data-action="worksheet"],[data-action="clear"],[data-import],[data-open-doc]',
      );
    if (!can('archive.manage')) disable('[data-action="save"],[data-delete-doc]');
    if (!can('dictionary.manage')) disable('[data-dict],[data-dict-import]');
    root.querySelectorAll('[data-tab]').forEach(
      (button) =>
        (button.onclick = () => {
          tab = button.dataset.tab;
          render();
        }),
    );
    root.querySelectorAll('[data-pos-field]').forEach((el) => {
      const update = () => {
        p().data[el.dataset.posField] = el.type === 'number' ? num(el.value) : el.value;
        save();
        if (el.dataset.posField === 'product_name') render();
      };
      el.onchange = update;
      if (el.tagName === 'TEXTAREA' || el.type === 'text')
        el.oninput = () => {
          p().data[el.dataset.posField] = el.value;
          save();
        };
    });
    root.querySelectorAll('[data-head]').forEach(
      (el) =>
        (el.onchange = el.oninput =
          () => {
            doc.head[el.dataset.head] = el.value;
            save();
          }),
    );
    root.querySelectorAll('[data-printer]').forEach(
      (el) =>
        (el.oninput = () => {
          doc.printer[el.dataset.printer] = el.value;
          save();
        }),
    );
    root.querySelectorAll('[data-buyer]').forEach(
      (el) =>
        (el.oninput = () => {
          doc.buyer[el.dataset.buyer] = el.value;
          save();
        }),
    );
    root.querySelectorAll('[data-ws]').forEach(
      (el) =>
        (el.onchange = () => {
          const it = doc.ws.items[+el.dataset.ws];
          it[el.dataset.wsKey] = el.type === 'number' ? num(el.value) : el.value;
          save();
          render();
        }),
    );
    root.querySelectorAll('[data-position]').forEach(
      (el) =>
        (el.onclick = () => {
          posIndex = +el.dataset.position;
          render();
        }),
    );
    root.querySelectorAll('[data-remove-position]').forEach(
      (el) =>
        (el.onclick = () => {
          if (doc.positions.length > 1) {
            doc.positions.splice(+el.dataset.removePosition, 1);
            posIndex = Math.min(posIndex, doc.positions.length - 1);
            save();
            render();
          }
        }),
    );
    root.querySelector('[data-attachment]')?.addEventListener('change', async (e) => {
      const files = [...(e.target.files || [])];
      p().attachments = [
        ...(p().attachments || []),
        ...(await Promise.all(
          files.map(async (file) => ({
            name: file.name,
            type: file.type,
            size: file.size,
            data: await fileData(file),
          })),
        )),
      ];
      save();
      render();
    });
    root.querySelectorAll('[data-remove-attachment]').forEach(
      (el) =>
        (el.onclick = () => {
          p().attachments.splice(+el.dataset.removeAttachment, 1);
          save();
          render();
        }),
    );
    root.querySelectorAll('[data-dict]').forEach(
      (el) =>
        (el.onchange = () => {
          state.dict[el.dataset.dict] = el.value
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
          save();
          flash = 'Zapisano wartości słownika.';
          render();
        }),
    );
    root.querySelectorAll('[data-open-doc]').forEach(
      (el) =>
        (el.onclick = () => {
          doc = normalize(state.docs[+el.dataset.openDoc]);
          state.current = doc;
          posIndex = 0;
          tab = 'form';
          save();
          render();
        }),
    );
    root.querySelectorAll('[data-delete-doc]').forEach(
      (el) =>
        (el.onclick = () => {
          state.docs.splice(+el.dataset.deleteDoc, 1);
          save();
          render();
        }),
    );
    root.querySelector('[data-dict-import]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        let dict = data.dictionaries || data.dict || data.dictionary || data.data || data;
        if (Array.isArray(dict?.items))
          dict = Object.fromEntries(
            dict.items.map((item) => [item.key || item.name, item.values || item.items || []]),
          );
        const map = {
          products: 'products',
          other_criteria: 'criteria',
          dimensions: 'dimensions',
          filter_colors: 'colors',
          box_paper_colors: 'boxColors',
          print_types: 'print',
          orders_clients: 'ordersClients',
          grammages: 'grammage',
          print_covers: 'sides',
          color_spaces: 'colorspace',
          press_combinations: 'press',
          varnishes: 'varnish',
          foil_options: 'foil',
          perforations: 'perforation',
          yes_no: 'yesno',
          display_prints: 'displaySides',
          printers: 'printers',
          priorities: 'priority',
          statuses: 'status',
        };
        let categories = 0,
          added = 0,
          seen = 0;
        for (const [oldKey, newKey] of Object.entries(map)) {
          const source = dict?.[oldKey] ?? dict?.[newKey];
          if (!Array.isArray(source)) continue;
          categories++;
          const values = source
            .map((item) => {
              if (typeof item === 'string') return item.trim();
              const pl = String(item?.pl ?? item?.name ?? item?.value ?? '').trim(),
                en = String(item?.en ?? '').trim();
              return newKey === 'printers' && en && en !== pl ? `${pl} | ${en}` : pl;
            })
            .filter(Boolean);
          const current = state.dict[newKey] || [];
          for (const value of values) {
            seen++;
            if (!current.includes(value)) {
              current.push(value);
              added++;
            }
          }
          state.dict[newKey] = current;
        }
        if (!categories) throw Error('Nie rozpoznano kategorii słownika z pliku.');
        save();
        flash = `Import słownika 1.0: ${categories} kategorii, ${seen} wpisów, ${added} nowych wartości.`;
        render();
      } catch (error) {
        flash = `Import słownika nie powiódł się: ${error.message}`;
        render();
      } finally {
        e.target.value = '';
      }
    });
    root.querySelector('[data-import]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const x = JSON.parse(await file.text());
        if (x.type === 'emburn-zamowienia-v2') {
          if (can('archive.manage') && Array.isArray(x.docs)) state.docs = x.docs.map(normalize);
          if (can('dictionary.manage') && x.dict) state.dict = x.dict;
          doc = normalize(x.current);
          flash = 'Wczytano kopię modułu.';
        } else {
          doc = normalize(x.current || x);
          flash = 'Wczytano zamówienie.';
        }
        state.current = doc;
        posIndex = 0;
        tab = 'form';
        save();
        render();
      } catch (error) {
        flash = `Import nie powiódł się: ${error.message}`;
        render();
      }
    });
    root
      .querySelectorAll('[data-action]')
      .forEach((el) => (el.onclick = () => action(el.dataset.action)));
  }
  function fileData(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }
  async function action(which) {
    if (which === 'legacy') {
      if (
        !can('archive.manage') ||
        !can('dictionary.manage') ||
        !can('document.edit') ||
        !confirm('Przenieść brakujące zamówienia i słownik do bazy?')
      )
        return;
      try {
        const old = JSON.parse(localStorage.getItem(KEY) || '{}');
        for (const d of old.docs || [])
          if (d?.head?.number && !state.docs.some((x) => x.head?.number === d.head.number))
            state.docs.push(normalize(d));
        for (const [k, values] of Object.entries(old.dict || {}))
          if (Array.isArray(values))
            state.dict[k] = [...new Set([...(state.dict[k] || []), ...values])];
        if (old.current && confirm('Wczytać także lokalny szkic jako swój bieżący dokument?'))
          doc = normalize(old.current);
        legacyAvailable = false;
        save();
        flash = 'Przenoszenie danych…';
        render();
      } catch (error) {
        flash = error.message;
        render();
      }
      return;
    }
    if (which === 'add-position') {
      doc.positions.push(newPosition());
      posIndex = doc.positions.length - 1;
      save();
      render();
      return;
    }
    if (which === 'worksheet') {
      const old = doc.ws?.items || [];
      doc.ws = {
        meta: doc.ws?.meta || { production_order_no: `${doc.head.number}-P` },
        items: doc.positions.map((x) => {
          const prev = old.find((i) => i.pos === x.id);
          return {
            pos: x.id,
            product_name: x.data.product_name,
            lot_number: x.data.lot_number,
            production_planned:
              num(x.data.qty_production) || num(x.data.qty_net) + num(x.data.qty_buffer),
            production_made: prev?.production_made || 0,
            production_waste: prev?.production_waste || 0,
            waste_reason: prev?.waste_reason || '',
            invoice_status: prev?.invoice_status || 'Brak',
          };
        }),
      };
      save();
      tab = 'worksheet';
      if (!(await store.saveNow())) {
        flash = 'Nie zapisano zamówienia. Sprawdź komunikat zapisu.';
        render();
        return;
      }
      try {
        await sharedSession.client.request('rpc/mes2_publish_card', {
          method: 'POST',
          body: {
            p_number: doc.head.number,
            p_payload: { items: doc.ws.items, meta: doc.ws.meta },
          },
        });
        flash = 'Przekazano plan do centralnej Karty pracy.';
      } catch (e) {
        flash = 'Nie przekazano planu do Karty pracy: ' + e.message;
      }
      render();
      return;
    }
    if (which === 'dict-export') {
      const map = {
        products: 'products',
        other_criteria: 'criteria',
        dimensions: 'dimensions',
        filter_colors: 'colors',
        box_paper_colors: 'boxColors',
        print_types: 'print',
        orders_clients: 'ordersClients',
        grammages: 'grammage',
        print_covers: 'sides',
        color_spaces: 'colorspace',
        press_combinations: 'press',
        varnishes: 'varnish',
        foil_options: 'foil',
        perforations: 'perforation',
        yes_no: 'yesno',
        display_prints: 'displaySides',
        printers: 'printers',
        priorities: 'priority',
        statuses: 'status',
      };
      const dictionaries = Object.fromEntries(
        Object.entries(map).map(([legacy, key]) => [
          legacy,
          (state.dict[key] || STORE[key] || []).map((value) => {
            const parts = String(value).split(' | ');
            return { pl: parts[0], en: parts.slice(1).join(' | ') || parts[0] };
          }),
        ]),
      );
      const blob = new Blob([JSON.stringify(dictionaries, null, 2)], { type: 'application/json' });
      download(blob, 'slownik-zamowien.json');
      return;
    }
    if (which === 'new') {
      doc = defaults();
      state.current = doc;
      posIndex = 0;
      tab = 'form';
      save();
      render();
      return;
    }
    if (which === 'save') {
      doc.saved_at = new Date().toISOString();
      const i = state.docs.findIndex((x) => x.head?.number === doc.head.number);
      if (i < 0) state.docs.unshift(structuredClone(doc));
      else state.docs[i] = structuredClone(doc);
      save();
      flash = `Zapisano ${doc.head.number} w archiwum bazy.`;
      render();
      return;
    }
    if (which === 'export') {
      const blob = new Blob(
        [
          JSON.stringify(
            {
              type: 'emburn-zamowienia-v2',
              exported_at: new Date().toISOString(),
              current: doc,
              docs: state.docs,
              dict: state.dict,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      );
      download(blob, `zamowienia-${doc.head.number || 'kopia'}.json`);
      return;
    }
    if (which === 'clear') {
      if (confirm('Przywrócić pusty szkic? Archiwum i słowniki pozostaną bez zmian.')) {
        doc = defaults();
        posIndex = 0;
        tab = 'form';
        save();
        render();
      }
      return;
    }
    if (which === 'print') {
      document.body.classList.add('po-print');
      window.onafterprint = () => document.body.classList.remove('po-print');
      window.print();
      return;
    }
    if (which === 'pdf') {
      makePdf();
    }
  }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name.replace(/[\\/:*?"<>|]+/g, '_');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function makePdf() {
    const J = window.jspdf?.jsPDF;
    if (!J) {
      flash = 'Nie udało się uruchomić generatora PDF.';
      render();
      return;
    }
    try {
      const pdf = new J({ unit: 'mm', format: 'a4' }),
        w = pdf.internal.pageSize.getWidth(),
        margin = 14,
        contentW = w - 2 * margin;
      let y = 43;
      const navy = [20, 58, 99],
        blue = [47, 109, 181],
        pale = [232, 239, 247],
        gray = [83, 102, 126],
        line = [207, 218, 231],
        stripe = [248, 250, 252],
        font = 'EmburnSans';
      const bytes = new Uint8Array(
        await (await fetch(new URL('../vendor/bobina-font.ttf', import.meta.url))).arrayBuffer(),
      );
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      pdf.addFileToVFS('EmburnSans.ttf', btoa(binary));
      pdf.addFont('EmburnSans.ttf', font, 'normal');
      pdf.addFont('EmburnSans.ttf', font, 'bold');
      const text = (s, x, yy, size = 9, color = gray, opt = {}) => {
        pdf.setFont(font, opt.bold ? 'bold' : 'normal');
        pdf.setFontSize(size);
        pdf.setTextColor(...color);
        pdf.text(String(s ?? '—'), x, yy, {
          maxWidth: opt.maxWidth || contentW,
          align: opt.align || 'left',
        });
      };
      const header = () => {
        pdf.setFillColor(...navy);
        pdf.rect(0, 0, w, 34, 'F');
        pdf.setFillColor(...blue);
        pdf.roundedRect(margin, 7, 16, 16, 2, 2, 'F');
        text('E', margin + 5.2, 18.3, 12, [255, 255, 255], { bold: true });
        text('ZAMÓWIENIE DO DRUKARNI', margin + 22, 11, 8, [204, 222, 242], { bold: true });
        text(doc.head.number, margin + 22, 20, 15, [255, 255, 255], { bold: true });
        text(
          `Status: ${doc.head.status || 'robocze'} · Priorytet: ${doc.head.priority || 'normalny'}`,
          w - margin,
          11,
          8,
          [255, 255, 255],
          { align: 'right', maxWidth: 82 },
        );
        text(
          `Termin dostawy: ${doc.head.delivery_date || '—'}`,
          w - margin,
          20,
          8,
          [204, 222, 242],
          { align: 'right', maxWidth: 82 },
        );
      };
      header();
      const ensure = (h) => {
        if (y + h > 278) {
          pdf.addPage();
          header();
          y = 43;
        }
      };
      const band = (title) => {
        ensure(24);
        pdf.setFillColor(...pale);
        pdf.setDrawColor(...line);
        pdf.roundedRect(margin, y, contentW, 8, 1, 1, 'FD');
        pdf.setFillColor(...blue);
        pdf.rect(margin, y, 1.4, 8, 'F');
        text(title.toUpperCase(), margin + 4, y + 5.5, 8.5, navy, { bold: true });
        y += 11;
      };
      const row = (label, value, idx = 0) => {
        const valueText = String(value ?? '').trim() || '—',
          labelW = 61,
          pad = 3,
          lines = pdf.splitTextToSize(valueText, contentW - labelW - pad * 2),
          h = Math.max(7, lines.length * 4.2 + 2.5);
        ensure(h);
        if (idx % 2 === 0) {
          pdf.setFillColor(...stripe);
          pdf.rect(margin, y, contentW, h, 'F');
        }
        pdf.setDrawColor(...line);
        pdf.line(margin, y + h, w - margin, y + h);
        text(label, margin + pad, y + 4.7, 8, gray, { bold: true, maxWidth: labelW - 4 });
        text(lines, margin + labelW, y + 4.7, 9, navy, { maxWidth: contentW - labelW - pad * 2 });
        y += h;
      };
      const parties = () => {
        band('Dane stron');
        const gap = 5,
          boxW = (contentW - gap) / 2,
          entries = [
            [
              ['ZAMAWIAJĄCY', doc.buyer.company, doc.buyer.address, doc.buyer.id],
              [
                'DRUKARNIA',
                doc.printer.company || 'Nie wskazano',
                doc.printer.name,
                doc.printer.email,
                doc.printer.address,
              ],
            ],
          ];
        const boxes = entries[0].map((lines, i) => {
          const h = 24;
          return { lines, i, h };
        });
        ensure(30);
        boxes.forEach(({ lines, i }) => {
          const x = margin + i * (boxW + gap);
          pdf.setFillColor(...stripe);
          pdf.setDrawColor(...line);
          pdf.roundedRect(x, y, boxW, 24, 1, 1, 'FD');
          text(lines[0], x + 3, y + 5, 7, [71, 112, 154], { bold: true, maxWidth: boxW - 6 });
          text(lines.slice(1).filter(Boolean).join(' · '), x + 3, y + 11, 8, navy, {
            bold: true,
            maxWidth: boxW - 6,
          });
          const rest = lines.slice(2).filter(Boolean).join(' · ');
          if (rest) text(rest, x + 3, y + 17, 7, gray, { maxWidth: boxW - 6 });
        });
        y += 28;
        row('Osoba zamawiająca', doc.head.issued_by || '—', 0);
        row('Zatwierdził', doc.head.approved_by || '—', 1);
      };
      parties();
      doc.positions.forEach((p, i) => {
        ensure(34);
        y += 3;
        band(`Pozycja ${i + 1} · ${p.data.product_name || 'Produkt'}`);
        const meta = [
          ['Produkt', p.data.product_type],
          ['Numer wewnętrzny', p.data.internal_no],
          ['Plik', p.data.file_ref],
          ['Termin dostawy', doc.head.delivery_date],
        ];
        meta.forEach(([k, v], j) => row(k, v, j));
        for (const [, title, fields] of sections) {
          const visible = fields.filter(([key]) => String(p.data[key] ?? '').trim() !== '');
          if (!visible.length) continue;
          band(title);
          visible.forEach(([key, label], j) => row(label, p.data[key], j));
        }
      });
      const count = pdf.getNumberOfPages();
      for (let i = 1; i <= count; i++) {
        pdf.setPage(i);
        pdf.setDrawColor(...line);
        pdf.line(margin, 284, w - margin, 284);
        text('EMBURN · Zamówienie do drukarni', margin, 289, 7, gray);
        text(`Strona ${i} z ${count}`, w - margin, 289, 7, gray, { align: 'right', maxWidth: 45 });
      }
      pdf.save(`${doc.head.number || 'zamowienie'}.pdf`);
    } catch (error) {
      flash = `Nie udało się przygotować PDF: ${error.message}`;
      render();
    }
  }
  render();
}
