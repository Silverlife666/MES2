import { warnOptional } from './error-feedback.js?v=mes2-48';
import { refreshFailed, refreshRecovered } from './error-feedback.js?v=mes2-48';
import { myRabenHeaders, myRabenRow } from './packing-exports.js?v=mes2-48';
import { sharedSession } from './shared-session.js?v=mes2-48';
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=mes2-48';
import { loadVendorAsset } from './vendor-assets.js?v=mes2-48';
const recoveryByUser = new Map();
const DEFAULT_SELLER = {
  name: 'Emburn tobacco s.c.',
  persons: 'D. Łączek, K. Łączek',
  street: 'Myśliwska 100',
  zip: '42-400',
  city: 'Zawiercie',
  nip: '649-222-19-15',
  email: 'info@emburn.pl',
  phone: '+48 664-934-424',
  eori: 'PL649222191500000',
  rex: 'PLREX390000224490',
};
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const n = (v) => {
  const x = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(x) ? x : 0;
};
const fmt = (v) => n(v).toLocaleString('pl-PL', { maximumFractionDigits: 2 });
const today = () => {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
};
const uid = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const cleanName = (v) => String(v || 'packing-list').replace(/[^\w-]+/g, '_');
const baseDoc = () => ({
  number: `PL/${new Date().getFullYear()}/${String(Date.now()).slice(-9)}`,
  created_at: today(),
  sent_at: '',
  planned_delivery: '',
  status: 'roboczy',
  delivery_type: 'kompletna',
  language: 'PL',
  sender: DEFAULT_SELLER.name,
  recipient: '',
  delivery_place: '',
  recipient_address: '',
  recipient_zip: '',
  recipient_city: '',
  recipient_country: 'PL',
  recipient_contact: '',
  recipient_phone: '',
  recipient_vat: '',
  recipient_siret: '',
  recipient_eori: '',
  recipient_email: '',
  carrier: '',
  waybill: '',
  ship_status: 'nie nadana',
  src_ref: '',
  po_no: '',
  salesperson: '',
  packed_by: '',
  checked_by: '',
  balance: '',
  seller: { ...DEFAULT_SELLER },
  items: [],
  pallets: [],
  pod: {},
  claim: {},
});
export async function mountPackingList(root) {
  const token = uid();
  root.dataset.packingListMount = token;
  const current = () =>
    root.isConnected &&
    root.dataset.packingListMount === token &&
    location.hash === '#/modul/packing-list';
  const client = sharedSession.client,
    rights = sharedSession.permissions,
    userId = sharedSession.member?.id;
  const can = (k) => rights.has('packinglist.' + k);
  let state,
    doc,
    tab = 'doc',
    editItem = null,
    editPallet = null,
    flash = '',
    pdfFont = 'helvetica',
    invoiceImport = null;
  let legacyAvailable = false;
  try {
    const x = JSON.parse(localStorage.getItem('emburn-mes-2-demo-packing-list-v1') || 'null');
    legacyAvailable = !!(x && (x.current?.number || x.docs?.length || x.dict?.length));
  } catch {
    warnOptional('packing-list: opcjonalna operacja nie powiodła się.');
  }
  let sharedVersion = null,
    draftVersion = null,
    sharedSeller = null,
    baselineShared = '',
    baselineDraft = '',
    timer = null,
    busy = false,
    pending = false,
    blocked = false;
  const sharedData = () => ({
    docs: state.docs,
    dict: state.dict,
    seller: sharedSeller,
    cap: state.cap,
  });
  function hydrate(x) {
    if (!Array.isArray(x?.shared?.docs) || !Array.isArray(x?.shared?.dict))
      throw Error('Nieprawidłowa odpowiedź Packing List.');
    sharedVersion = x.shared_version;
    draftVersion = x.draft_version;
    sharedSeller = x.shared.seller || null;
    state = {
      docs: x.shared.docs,
      dict: x.shared.dict,
      seller: sharedSeller || { ...DEFAULT_SELLER },
      cap: n(x.shared.cap),
      current: x.draft || baseDoc(),
    };
    doc = state.current;
    baselineShared = JSON.stringify(sharedData());
    baselineDraft = JSON.stringify(x.draft || null);
  }
  async function load() {
    hydrate(await client.request('rpc/mes2_packing_list_snapshot', { method: 'POST', body: {} }));
  }
  function status() {
    if (!current()) return;
    const el = root.querySelector('#packing-list-save-status');
    if (el) {
      el.textContent = blocked
        ? 'Zapis wstrzymany. Zachowaj kopię i odśwież dane.'
        : busy || pending
          ? 'Zapisywanie…'
          : '';
      el.setAttribute('role', 'status');
    }
    const recovery = root.querySelector('#packing-list-recovery');
    if (recovery) recovery.hidden = !blocked;
  }
  async function flush() {
    if (busy || blocked || !pending) return;
    pending = false;
    busy = true;
    status();
    const draftJson = JSON.stringify(doc),
      sharedJson = JSON.stringify(sharedData());
    const draft =
      draftJson !== baselineDraft && can('document.edit') ? JSON.parse(draftJson) : null;
    const shared = sharedJson !== baselineShared ? JSON.parse(sharedJson) : null;
    if (!draft && !shared) {
      busy = false;
      status();
      return;
    }
    try {
      const result = await client.request('rpc/mes2_packing_list_save', {
        method: 'POST',
        body: {
          p_draft: draft,
          p_shared: shared,
          p_draft_version: draftVersion,
          p_shared_version: sharedVersion,
        },
      });
      if (draft) draftVersion = result.draft_version;
      if (shared) sharedVersion = result.shared_version;
      if (draft) baselineDraft = draftJson;
      if (shared) baselineShared = sharedJson;
    } catch (error) {
      blocked = true;
      pending = true;
      recoveryByUser.set(userId, {
        current: structuredClone(doc),
        ...structuredClone(sharedData()),
      });
      flash = 'Nie zapisano zmian: ' + error.message;
      if (current()) {
        const msg = root.querySelector('.packing-status');
        if (msg) msg.textContent = flash;
      }
    } finally {
      busy = false;
      status();
      if (pending && !blocked) queueMicrotask(flush);
    }
  }
  const save = () => {
    state.current = doc;
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(flush, 500);
    status();
  };
  const summary = () => ({
    pallets: doc.pallets.length,
    cartons: doc.items.reduce((a, x) => a + n(x.Kartony), 0),
    pieces: doc.items.reduce((a, x) => a + n(x.Sztuki), 0),
    net: doc.items.reduce((a, x) => a + n(x.Masa), 0),
    grossCartons: doc.items.reduce((a, x) => a + n(x.MasaBr), 0),
    tare: doc.pallets.reduce((a, x) => a + n(x.tare), 0),
  });
  const itemName = (item) => [item?.Produkt || 'Pozycja', item?.LOT].filter(Boolean).join(' · ');
  const palletLines = (p) =>
    (p.lines || [])
      .map((l) => ({ line: l, item: doc.items.find((x) => x.id === l.id) }))
      .filter((x) => x.item && n(x.line.cartons) > 0);
  const palletCartons = (p) => palletLines(p).reduce((a, x) => a + n(x.line.cartons), 0);
  const stats = () => {
    const s = summary();
    return `<div class="packing-kpis"><div><small>Palety</small><b>${s.pallets}</b></div><div><small>Kartony</small><b>${fmt(s.cartons)}</b></div><div><small>Sztuki</small><b>${fmt(s.pieces)}</b></div><div><small>Masa netto [kg]</small><b>${fmt(s.net)}</b></div><div><small>Masa brutto kartonów [kg]</small><b>${fmt(s.grossCartons)}</b></div><div><small>Tara palet [kg]</small><b>${fmt(s.tare)}</b></div></div>`;
  };
  const actionButtons = () =>
    `<div class="packing-actions"><button class="button" data-action="save">Zapisz do archiwum</button><button class="button" data-action="pdf">Pobierz Packing List PDF</button><button class="button" data-action="labels">Pobierz etykiety palet PDF</button><button class="button" data-action="xlsx">XLSX</button><button class="button" data-action="ods">ODS</button><button class="button" data-action="myraben">myRaben XLSX</button><button class="button" data-action="csv">CSV</button><button class="button" data-action="xml">XML</button><button class="button" data-action="new">Nowy dokument</button></div>`;
  const tabs = [
    ['doc', 'Dokument'],
    ['items', 'Pozycje'],
    ['pallets', 'Palety'],
    ['receipt', 'Odbiór'],
    ['claim', 'Reklamacja'],
    ['dict', 'Słownik'],
    ['archive', 'Archiwum'],
  ];
  function render() {
    root.innerHTML = `${moduleHeading('Packing List', null, 'Dokumenty wysyłkowe, kompletacja palet i etykiety', 'DOKUMENTY · WYSYŁKI')}<p class="packing-status" id="packing-list-save-status" role="status"></p><div id="packing-list-recovery" hidden><button data-recovery="export">Pobierz kopię bieżących zmian</button> <button data-recovery="reload">Odśwież z bazy</button></div><section class="panel"><div class="packing-module-head"><div><span class="eyebrow">BIEŻĄCY DOKUMENT</span><h2>${esc(doc.number)}</h2><p>${esc(doc.recipient || 'Nie ustawiono odbiorcy')} · ${esc(doc.status)} · ${esc(doc.ship_status)}</p></div>${stats()}</div>${actionButtons()}<p class="packing-status">${esc(flash)}</p></section><nav class="card-tabs">${tabs.map(([id, label]) => `<button data-tab="${id}" class="${tab === id ? 'active' : ''}">${label}</button>`).join('')}</nav><div class="packing-content">${tab === 'doc' ? documentView() : tab === 'items' ? itemsView() : tab === 'pallets' ? palletsView() : tab === 'receipt' ? receiptView() : tab === 'claim' ? claimView() : tab === 'dict' ? dictionaryView() : archiveView()}</div>`;
    bindModuleLogout(root);
    bind();
    status();
  }
  function field(key, label, type = 'text', opts = null, wide = false) {
    const value = doc[key] ?? '';
    return `<label class="${wide ? 'packing-wide' : ''}">${label}${opts ? `<select name="${key}">${opts.map((x) => `<option ${x === value ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : `<input name="${key}" type="${type}" value="${esc(value)}">`}</label>`;
  }
  function documentView() {
    const sl = doc.seller || {};
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">NAGŁÓWEK WYSYŁKI</span><h2>Dane dokumentu</h2><p>Te dane pojawią się w Packing List PDF i na etykietach palet.</p></div></div><div class="online-form-grid packing-form">${field('number', 'Numer dokumentu')}${field('created_at', 'Data utworzenia', 'date')}${field('sent_at', 'Data wysyłki', 'date')}${field('planned_delivery', 'Planowana dostawa', 'date')}${field('status', 'Status', 'text', ['roboczy', 'zatwierdzony', 'wysłany', 'anulowany'])}${field('delivery_type', 'Dostawa', 'text', ['kompletna', 'częściowa'])}${field('language', 'Język PDF', 'text', ['PL', 'EN', 'DE', 'PL/EN'])}${field('sender', 'Nadawca')}${field('recipient', 'Odbiorca')}${field('delivery_place', 'Miejsce dostawy', 'text', null, true)}${field('recipient_address', 'Ulica i numer')}${field('recipient_zip', 'Kod pocztowy')}${field('recipient_city', 'Miasto')}${field('recipient_country', 'Kraj')}${field('recipient_contact', 'Osoba kontaktowa')}${field('recipient_phone', 'Telefon')}${field('recipient_email', 'E-mail')}${field('recipient_vat', 'VAT')}${field('recipient_siret', 'SIRET')}${field('recipient_eori', 'EORI')}${field('carrier', 'Przewoźnik')}${field('waybill', 'Numer listu przewozowego')}${field('src_ref', 'Dokument źródłowy')}${field('po_no', 'Numer zamówienia klienta')}${field('salesperson', 'Handlowiec')}${field('packed_by', 'Spakował')}${field('checked_by', 'Sprawdził')}${field('balance', 'Pozostałe do wysłania')}</div></section><section class="panel"><div class="online-section-head"><div><h2>Sprzedawca · dane domyślne</h2><p>Profil domyślny nowych dokumentów jest wspólny dla zespołu.</p></div><button class="button" data-action="save-seller">Zapisz profil domyślny</button></div><div class="online-form-grid packing-form">${[
      ['persons', 'Osoby'],
      ['street', 'Ulica'],
      ['zip', 'Kod pocztowy'],
      ['city', 'Miasto'],
      ['nip', 'NIP'],
      ['email', 'E-mail'],
      ['phone', 'Telefon'],
      ['eori', 'EORI'],
      ['rex', 'Numer REX'],
    ]
      .map(([k, l]) => `<label>${l}<input data-seller="${k}" value="${esc(sl[k] || '')}"></label>`)
      .join('')}</div></section>`;
  }
  function itemsView() {
    const editing = editItem && doc.items.find((x) => x.id === editItem);
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">TOWAR</span><h2>${editing ? 'Edytuj pozycję' : 'Pozycje dokumentu'}</h2><p>Wczytaj fakturę lub zamówienie, sprawdź odczytane dane i uzupełnij braki z lokalnego słownika.</p></div><button class="button" data-action="add-item">Dodaj pozycję</button></div><div class="card-form-actions"><label class="button file-button">Import faktury PDF / obrazu<input type="file" accept="application/pdf,image/*" id="invoice-file" data-import-kind="invoice"></label><label class="button file-button">Import zamówienia PDF / obrazu<input type="file" accept="application/pdf,image/*" id="order-file" data-import-kind="order"></label><label class="button file-button">Wczytaj z Generatora Karton i Paleta<input type="file" accept=".json,application/json" id="source-file"></label><label class="button file-button">Wczytaj pojedynczy dokument 1.0<input type="file" accept=".json,application/json" id="single-file"></label></div>${invoiceImport ? invoiceReview() : ''}<div class="online-form-grid packing-form">${[
      ['Produkt', 'Produkt', 'text'],
      ['SKU', 'SKU', 'text'],
      ['EAN_P', 'EAN produktu', 'text'],
      ['EAN_D', 'EAN display', 'text'],
      ['EAN_MC', 'EAN master case', 'text'],
      ['LOT', 'LOT', 'text'],
      ['Sztuki', 'Sztuki', 'number'],
      ['Jedn', 'J.m.', 'text'],
      ['Kartony', 'Kartony', 'number'],
      ['Masa', 'Masa netto kg', 'number'],
      ['MasaBr', 'Masa brutto kg', 'number'],
    ]
      .map(
        ([k, l, t]) =>
          `<label>${l}<input data-item="${k}" type="${t}" value="${esc(editing?.[k] ?? '')}"></label>`,
      )
      .join(
        '',
      )}<button class="button" data-action="save-item">${editing ? 'Zapisz pozycję' : 'Dodaj pozycję'}</button>${editing ? '<button data-action="cancel-item">Anuluj</button>' : ''}</div></section><section class="panel"><h2>Pozycje w dokumencie</h2>${doc.items.length ? `<div class="packing-table-wrap"><table><thead><tr><th>#</th><th>Produkt</th><th>SKU</th><th>LOT</th><th>Sztuki</th><th>Kartony</th><th>Netto kg</th><th>Brutto kg</th><th></th></tr></thead><tbody>${doc.items.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.Produkt)}</td><td>${esc(x.SKU)}</td><td>${esc(x.LOT)}</td><td>${fmt(x.Sztuki)}</td><td>${fmt(x.Kartony)}</td><td>${fmt(x.Masa)}</td><td>${fmt(x.MasaBr)}</td><td><button data-edit-item="${x.id}">Edytuj</button> <button data-delete-item="${x.id}">Usuń</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty-state">Brak pozycji. Dodaj produkt, zanim utworzysz etykiety.</div>'}</section>`;
  }
  function invoiceReview() {
    const v = invoiceImport;
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">ODCZYT DOKUMENTU · ${v.kind === 'order' ? 'ZAMÓWIENIE' : 'FAKTURA'}</span><h2>${esc(v.fileName)}</h2><p>${esc(v.message || 'Sprawdź dane i popraw pola przed dodaniem pozycji.')}</p></div><button data-action="invoice-cancel">Anuluj import</button></div><div class="online-form-grid packing-form"><label>Nadawca / sprzedawca<input data-import-party="sender" value="${esc(v.parties.sender || '')}"></label><label>Odbiorca / nabywca<input data-import-party="recipient" value="${esc(v.parties.recipient || '')}"></label><label>Dokument źródłowy<input data-import-party="src_ref" value="${esc(v.parties.src_ref || '')}"></label><label>Numer zamówienia<input data-import-party="po_no" value="${esc(v.parties.po_no || '')}"></label></div>${v.rows.length ? `<div class="packing-table-wrap"><table><thead><tr><th>Import</th><th>Opis odczytany z pliku</th><th>Ilość</th><th>J.m.</th><th>EAN</th><th>Dopasowanie słownika</th><th>Uzupełnione pola</th></tr></thead><tbody>${v.rows.map((r, i) => `<tr><td><input type="checkbox" data-import-row="${i}" ${r.selected ? 'checked' : ''}></td><td><input data-import-edit="${i}" data-key="name" value="${esc(r.name)}"></td><td><input data-import-edit="${i}" data-key="qty" type="number" value="${esc(r.qty)}"></td><td><input data-import-edit="${i}" data-key="unit" value="${esc(r.unit)}"></td><td><input data-import-edit="${i}" data-key="ean" value="${esc(r.ean)}"></td><td>${r.match ? `✓ ${esc(r.match.Produkt || r.match.SKU || 'Słownik')}` : 'Nie dopasowano'}</td><td>${esc(r.filled?.join(', ') || '—')}</td></tr>`).join('')}</tbody></table></div><div class="card-form-actions"><button class="button" data-action="invoice-apply">Dodaj zaznaczone pozycje i uzupełnij dokument</button></div>` : `<div class="empty-state">Nie udało się rozpoznać wierszy pozycji. Możesz poprawić tekst odczytu i ponowić analizę.<textarea data-import-raw>${esc(v.text || '')}</textarea><div class="card-form-actions"><button class="button" data-action="invoice-parse">Ponownie analizuj tekst</button></div></div>`}</section>`;
  }
  function palletsView() {
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">KOMPLETACJA</span><h2>Palety i etykiety</h2><p>Podział palet pozostaje edytowalny. Etykieta pokazuje zawartość przypisaną do konkretnej palety.</p></div><button class="button" data-action="add-pallet">Dodaj paletę</button></div><div class="online-form-grid packing-form"><label>Kartonów na paletę dla auto-rozkładu<input id="pallet-cap" type="number" min="1" value="${esc(state.cap || 0)}"></label><button class="button" data-action="split-pallets">Auto-rozkład</button></div></section>${
      doc.pallets.length
        ? doc.pallets
            .map(
              (p, i) =>
                `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">PALETA ${i + 1} / ${doc.pallets.length}</span><h2>${fmt(palletCartons(p))} kartonów</h2></div><div><button data-label-one="${i}">Pobierz etykietę PDF</button> <button data-edit-pallet="${i}">Edytuj paletę</button> <button data-delete-pallet="${i}">Usuń paletę</button></div></div><div class="online-form-grid packing-form">${[
                  ['status', 'Status', ['oczekuje', 'skompletowana', 'wydana']],
                  ['type', 'Typ palety', ['EUR', 'Półpaleta', 'Przemysłowa', 'Inna']],
                  ['len', 'Długość cm'],
                  ['wid', 'Szerokość cm'],
                  ['hgt', 'Wysokość cm'],
                  ['tare', 'Tara kg'],
                ]
                  .map(
                    ([k, l, o]) =>
                      `<label>${l}${o ? `<select data-pallet="${i}" data-key="${k}">${o.map((x) => `<option ${String(p[k] || '') === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : `<input data-pallet="${i}" data-key="${k}" type="number" value="${esc(p[k] || '')}">`}</label>`,
                  )
                  .join('')}</div><div class="online-form-grid packing-form">${doc.items
                  .map((it) => {
                    const line = (p.lines || []).find((x) => x.id === it.id);
                    return `<label>${esc(itemName(it))} · kartony<input data-pallet-line="${i}" data-item-id="${it.id}" type="number" min="0" value="${n(line?.cartons)}"></label>`;
                  })
                  .join('')}</div></section>`,
            )
            .join('')
        : '<section class="panel empty-state">Nie ma palet. Dodaj paletę lub użyj auto-rozkładu.</section>'
    }`;
  }
  function receiptView() {
    const p = doc.pod || {};
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">DOSTAWA</span><h2>Potwierdzenie odbioru</h2><p>Odbiór w wersji 2.0 zapisuje się przy dokumencie w lokalnym archiwum.</p></div></div><div class="online-form-grid packing-form"><label>Data i godzina odbioru<input data-pod="at" type="datetime-local" value="${esc(p.at || '')}"></label><label>Kto odebrał<input data-pod="by" value="${esc(p.by || '')}"></label><label class="packing-wide">Uwagi do odbioru<textarea data-pod="note">${esc(p.note || '')}</textarea></label></div><div class="card-form-actions"><button class="button" data-action="received-now">Odebrano teraz</button></div></section>`;
  }
  function claimView() {
    const c = doc.claim || {};
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">REKLAMACJA</span><h2>Protokół reklamacyjny</h2><p>Dane reklamacji są przechowywane w tym dokumencie i archiwizowane razem z nim.</p></div><button class="button" data-action="claim-pdf">Pobierz protokół PDF</button></div><div class="online-form-grid packing-form">${[
      ['type', 'Rodzaj'],
      ['date', 'Data stwierdzenia', 'date'],
      ['place', 'Miejsce'],
      ['vehicle', 'Pojazd / kierowca'],
      ['reporter', 'Zgłaszający'],
      ['demand', 'Żądanie'],
    ]
      .map(
        ([k, l, t]) =>
          `<label>${l}<input data-claim="${k}" type="${t || 'text'}" value="${esc(c[k] || '')}"></label>`,
      )
      .join(
        '',
      )}<label>Adnotacja na liście przewozowym<select data-claim="cmr"><option>—</option><option ${c.cmr === 'wpisano na liście przewozowym' ? 'selected' : ''}>wpisano na liście przewozowym</option><option ${c.cmr === 'nie wpisano' ? 'selected' : ''}>nie wpisano</option></select></label><label class="packing-wide">Opis szkody / braku<textarea data-claim="desc">${esc(c.desc || '')}</textarea></label></div></section>`;
  }
  function dictionaryView() {
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">DANE POWTARZALNE</span><h2>Słownik produktów</h2><p>Pozycję można zapisać w wspólnym słowniku i wczytać w kolejnych dokumentach.</p></div><button class="button" data-action="dict-add">Dodaj z bieżącej pozycji</button></div><div class="packing-table-wrap"><table><thead><tr><th>Produkt</th><th>SKU</th><th>EAN produktu</th><th>EAN display</th><th>EAN master case</th><th>LOT</th><th>Sztuki/karton</th></tr></thead><tbody>${state.dict.map((x, i) => `<tr><td>${esc(x.Produkt)}</td><td>${esc(x.SKU)}</td><td>${esc(x.EAN_P)}</td><td>${esc(x.EAN_D)}</td><td>${esc(x.EAN_MC)}</td><td>${esc(x.LOT)}</td><td>${fmt(x.SztMC)}</td><td><button data-dict-remove="${i}">Usuń</button></td></tr>`).join('')}</tbody></table></div><div class="card-form-actions"><button data-action="dict-export">Eksport słownika JSON</button><label class="button file-button">Import słownika JSON<input type="file" accept=".json,application/json" id="dict-file"></label><button data-action="dict-paste">Wklej z Excela</button><button data-action="dict-paste-apply">Zapisz wiersze</button></div><textarea id="dict-paste" hidden placeholder="Produkt · SKU · EAN produktu · EAN display · EAN master case · LOT · J.m. · sztuki/karton · netto · brutto"></textarea></section>`;
  }
  function archiveView() {
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">ARCHIWUM WSPÓLNE</span><h2>Zapisane Packing List</h2><p>Import wsteczny nie usuwa dokumentów. Starsze rekordy o tym samym numerze są pomijane.</p></div><div class="card-form-actions">${legacyAvailable && can('archive.manage') && can('dictionary.manage') && can('settings.manage') && can('document.edit') ? `<button data-action="legacy-import">Przenieś dane z tej przeglądarki</button>` : ''}<button data-action="archive-export">Eksport archiwum JSON</button><label class="button file-button">Import 1.0 / JSON<input type="file" accept=".json,application/json" id="archive-file"></label></div></div>${state.docs.length ? `<div class="packing-table-wrap"><table><thead><tr><th>Numer</th><th>Data utworzenia</th><th>Odbiorca</th><th>Status</th><th>Przesyłka</th><th>Pozycje</th><th>Palety</th><th>Zapis</th></tr></thead><tbody>${state.docs.map((x, i) => `<tr><td>${esc(x.number)}</td><td>${esc(x.created_at)}</td><td>${esc(x.recipient)}</td><td>${esc(x.status)}</td><td>${esc(x.ship_status || 'nie nadana')}</td><td>${x.items?.length || 0}</td><td>${x.pallets?.length || 0}</td><td><button data-open-doc="${i}">Otwórz kopię</button> <button data-delete-doc="${i}">Usuń</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty-state">Archiwum jest puste.</div>'}</section>`;
  }
  function bind() {
    const edit = can('document.edit'),
      archive = can('archive.manage'),
      dict = can('dictionary.manage'),
      settings = can('settings.manage'),
      exports = can('export');
    const disable = (selector) =>
      root.querySelectorAll(selector).forEach((el) => {
        el.disabled = true;
        el.setAttribute('aria-disabled', 'true');
      });
    if (!edit)
      disable(
        '[name],[data-seller],[data-pod],[data-claim],[data-pallet],[data-pallet-line],[data-edit-item],[data-delete-item],[data-edit-pallet],[data-delete-pallet],#single-file,#source-file,#invoice-file,#order-file,[data-action="new"],[data-action="add-item"],[data-action="save-item"],[data-action="add-pallet"],[data-action="split-pallets"],[data-action="received-now"],[data-action="invoice-apply"]',
      );
    if (!archive) disable('[data-action="save"],[data-delete-doc],#archive-file');
    if (!edit) disable('[data-open-doc]');
    if (!dict) disable('[data-action^="dict-"],[data-dict-remove],#dict-file,#dict-paste');
    if (!settings) disable('[data-action="save-seller"]');
    if (!exports)
      disable(
        '[data-action="pdf"],[data-action="labels"],[data-action="xlsx"],[data-action="ods"],[data-action="myraben"],[data-action="csv"],[data-action="xml"],[data-label-one],[data-action="claim-pdf"],[data-action="archive-export"],[data-action="dict-export"]',
      );
    root.querySelectorAll('[data-recovery]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (b.dataset.recovery === 'export') {
            download(
              'packing-list-kopia-zmian.json',
              new Blob(
                [
                  JSON.stringify(
                    recoveryByUser.get(userId) || { current: doc, ...sharedData() },
                    null,
                    2,
                  ),
                ],
                { type: 'application/json' },
              ),
            );
            return;
          }
          if (!confirm('Odrzucić niezapisane zmiany i wczytać dane z bazy?')) return;
          clearTimeout(timer);
          if (busy) return;
          try {
            await load();
            recoveryByUser.delete(userId);
            pending = false;
            blocked = false;
            flash = 'Wczytano dane z bazy.';
            render();
          } catch (error) {
            flash = error.message;
            render();
          }
        }),
    );
    root.querySelectorAll('[data-tab]').forEach(
      (b) =>
        (b.onclick = () => {
          tab = b.dataset.tab;
          render();
        }),
    );
    root.querySelectorAll('[name]').forEach(
      (el) =>
        (el.oninput = el.onchange =
          () => {
            doc[el.name] = el.type === 'number' ? n(el.value) : el.value;
            save();
          }),
    );
    root.querySelectorAll('[data-seller]').forEach(
      (el) =>
        (el.oninput = () => {
          doc.seller = { ...(doc.seller || {}), [el.dataset.seller]: el.value };
          save();
        }),
    );
    root.querySelectorAll('[data-pod]').forEach(
      (el) =>
        (el.oninput = () => {
          doc.pod = { ...(doc.pod || {}), [el.dataset.pod]: el.value };
          save();
        }),
    );
    root.querySelectorAll('[data-claim]').forEach(
      (el) =>
        (el.oninput = () => {
          doc.claim = { ...(doc.claim || {}), [el.dataset.claim]: el.value };
          save();
        }),
    );
    root.querySelectorAll('[data-pallet]').forEach(
      (el) =>
        (el.onchange = () => {
          const p = doc.pallets[+el.dataset.pallet];
          p[el.dataset.key] = el.type === 'number' ? n(el.value) : el.value;
          save();
        }),
    );
    root.querySelectorAll('[data-pallet-line]').forEach(
      (el) =>
        (el.onchange = () => {
          const p = doc.pallets[+el.dataset.palletLine],
            id = el.dataset.itemId;
          p.lines = (p.lines || []).filter((x) => x.id !== id);
          if (n(el.value) > 0) p.lines.push({ id, vid: '', cartons: n(el.value) });
          save();
          render();
        }),
    );
    root.querySelectorAll('[data-edit-item]').forEach(
      (b) =>
        (b.onclick = () => {
          editItem = b.dataset.editItem;
          tab = 'items';
          render();
        }),
    );
    root.querySelectorAll('[data-delete-item]').forEach(
      (b) =>
        (b.onclick = () => {
          doc.items = doc.items.filter((x) => x.id !== b.dataset.deleteItem);
          doc.pallets.forEach(
            (p) => (p.lines = (p.lines || []).filter((x) => x.id !== b.dataset.deleteItem)),
          );
          save();
          render();
        }),
    );
    root.querySelectorAll('[data-edit-pallet]').forEach(
      (b) =>
        (b.onclick = () => {
          editPallet = +b.dataset.editPallet;
          flash = `Paleta ${editPallet + 1} jest edytowana bezpośrednio w polach poniżej.`;
          render();
        }),
    );
    root.querySelectorAll('[data-delete-pallet]').forEach(
      (b) =>
        (b.onclick = () => {
          doc.pallets.splice(+b.dataset.deletePallet, 1);
          save();
          render();
        }),
    );
    root
      .querySelectorAll('[data-label-one]')
      .forEach((b) => (b.onclick = () => downloadLabel(+b.dataset.labelOne)));
    root.querySelectorAll('[data-open-doc]').forEach(
      (b) =>
        (b.onclick = () => {
          doc = structuredClone(state.docs[+b.dataset.openDoc]);
          save();
          tab = 'doc';
          render();
        }),
    );
    root.querySelectorAll('[data-delete-doc]').forEach(
      (b) =>
        (b.onclick = () => {
          state.docs.splice(+b.dataset.deleteDoc, 1);
          save();
          render();
        }),
    );
    root.querySelectorAll('[data-dict-remove]').forEach(
      (b) =>
        (b.onclick = () => {
          state.dict.splice(+b.dataset.dictRemove, 1);
          save();
          render();
        }),
    );
    root
      .querySelectorAll('[data-action]')
      .forEach((b) => (b.onclick = () => action(b.dataset.action)));
    root.querySelector('#archive-file')?.addEventListener('change', (e) => {
      importArchive(e.target.files?.[0]);
      e.target.value = '';
    });
    root.querySelector('#dict-file')?.addEventListener('change', (e) => {
      importDict(e.target.files?.[0]);
      e.target.value = '';
    });
    root
      .querySelector('#single-file')
      ?.addEventListener('change', (e) => importSingle(e.target.files?.[0]));
    root
      .querySelector('#source-file')
      ?.addEventListener('change', (e) => importSource(e.target.files?.[0]));
    root.querySelector('#invoice-file')?.addEventListener('change', (e) => {
      readInvoice(e.target.files?.[0], 'invoice');
      e.target.value = '';
    });
    root.querySelector('#order-file')?.addEventListener('change', (e) => {
      readInvoice(e.target.files?.[0], 'order');
      e.target.value = '';
    });
    root
      .querySelectorAll('[data-import-party]')
      .forEach(
        (el) => (el.oninput = () => (invoiceImport.parties[el.dataset.importParty] = el.value)),
      );
    root
      .querySelectorAll('[data-import-row]')
      .forEach(
        (el) =>
          (el.onchange = () => (invoiceImport.rows[+el.dataset.importRow].selected = el.checked)),
      );
    root.querySelectorAll('[data-import-edit]').forEach(
      (el) =>
        (el.oninput = () => {
          const r = invoiceImport.rows[+el.dataset.importEdit];
          r[el.dataset.key] = el.dataset.key === 'qty' ? n(el.value) : el.value;
          updateDictionaryMatch(r);
        }),
    );
    root
      .querySelector('[data-import-raw]')
      ?.addEventListener('input', (e) => (invoiceImport.text = e.target.value));
    root.querySelectorAll('[data-import-edit]').forEach(
      (el) =>
        (el.onchange = () => {
          const r = invoiceImport.rows[+el.dataset.importEdit];
          r[el.dataset.key] = el.dataset.key === 'qty' ? n(el.value) : el.value;
          updateDictionaryMatch(r);
        }),
    );
  }
  async function importArchive(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()),
        incoming = Array.isArray(data)
          ? data
          : Array.isArray(data.docs)
            ? data.docs
            : Array.isArray(data.items) && data.format === 'pl_archive'
              ? data.items
              : data.number
                ? [data]
                : [];
      if (!incoming.length) throw Error('Plik nie zawiera dokumentów w polu docs.');
      let added = 0,
        updated = 0,
        skipped = 0;
      for (const raw of incoming) {
        if (!raw?.number) {
          skipped++;
          continue;
        }
        const i = state.docs.findIndex((x) => x.number === raw.number);
        if (i < 0) {
          state.docs.push({
            ...raw,
            saved_at: raw.saved_at || data.exported_at || new Date().toISOString(),
          });
          added++;
        } else if (
          (Date.parse(raw.saved_at) || Date.parse(data.exported_at) || 0) >
          (Date.parse(state.docs[i].saved_at) || 0)
        ) {
          state.docs[i] = { ...raw, saved_at: raw.saved_at || data.exported_at };
          updated++;
        } else skipped++;
      }
      save();
      flash = `Import archiwum zakończony: dodano ${added}, zaktualizowano ${updated}, pominięto ${skipped}.`;
      render();
    } catch (error) {
      flash = `Nie udało się zaimportować archiwum: ${error.message}`;
      render();
    }
  }
  async function importDict(file) {
    if (!file) return;
    try {
      const x = JSON.parse(await file.text()),
        rows = Array.isArray(x)
          ? x
          : Array.isArray(x.items)
            ? x.items
            : Array.isArray(x.dict)
              ? x.dict
              : [];
      if (!rows.length) throw Error('Plik nie zawiera wpisów (items).');
      const before = state.dict.length;
      mergeDict(rows);
      flash = `Import słownika zakończony: plik zawiera ${rows.length} wpisy, słownik ma teraz ${state.dict.length} rekordów (${state.dict.length - before} nowych).`;
      render();
    } catch (error) {
      flash = `Błąd importu słownika: ${error.message}`;
      render();
    }
  }
  async function importSingle(file) {
    if (!file) return;
    try {
      const x = JSON.parse(await file.text()),
        incoming = x.document || x.current || x;
      if (!incoming?.number) throw Error('Plik nie zawiera dokumentu Packing List.');
      doc = {
        ...baseDoc(),
        ...incoming,
        items: Array.isArray(incoming.items)
          ? incoming.items.map((y) => ({ ...y, id: y.id || uid() }))
          : [],
        pallets: Array.isArray(incoming.pallets) ? incoming.pallets : [],
      };
      save();
      flash = `Wczytano dokument ${doc.number}.`;
      render();
    } catch (error) {
      flash = `Import dokumentu nie powiódł się: ${error.message}`;
      render();
    }
  }
  async function importSource(file) {
    if (!file) return;
    try {
      const x = JSON.parse(await file.text());
      if (x.type === 'emburn-packing-list-handoff-v1' && x.item) {
        const it = x.item,
          id = uid();
        doc.items.push({
          id,
          Produkt: it.Produkt || 'Master Case',
          SKU: it.SKU || '',
          EAN_P: it.EAN_P || '',
          EAN_D: it.EAN_D || '',
          EAN_MC: it.EAN_MC || '',
          LOT: it.LOT || '',
          Sztuki: n(it.Sztuki),
          Jedn: it.Jedn || 'szt',
          Kartony: n(it.Kartony),
          Masa: n(it.Masa),
          MasaBr: n(it.MasaBr),
          SztMC: n(it.SztMC),
          MasaMC: n(it.MasaMC),
          MasaBrMC: n(it.MasaBrMC),
        });
        for (const p of Array.isArray(x.pallets) ? x.pallets : [])
          doc.pallets.push({
            status: p.status || 'oczekuje',
            type: p.type || 'EUR',
            len: n(p.length_cm),
            wid: n(p.width_cm),
            hgt: n(p.height_cm),
            tare: n(p.tare_kg),
            lines: (p.lines || []).map((l) => ({ id, vid: '', cartons: n(l.cartons) })),
          });
        save();
        flash = 'Zaimportowano pozycję i palety z Generatora Karton i Paleta.';
      } else if (x.number) {
        doc = {
          ...baseDoc(),
          ...x,
          items: Array.isArray(x.items) ? x.items.map((y) => ({ ...y, id: y.id || uid() })) : [],
          pallets: Array.isArray(x.pallets) ? x.pallets : [],
        };
        save();
        flash = `Wczytano dokument ${doc.number}.`;
      } else
        throw Error('Nie rozpoznano pliku Generatora Karton i Paleta ani pojedynczego dokumentu.');
      render();
    } catch (error) {
      flash = `Import nie powiódł się: ${error.message}`;
      render();
    }
  }
  async function loadScript(src, globalName) {
    if (window[globalName]) return window[globalName];
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(Error(`Nie udało się pobrać biblioteki odczytu (${src}).`));
      document.head.append(s);
    });
    if (!window[globalName]) throw Error('Biblioteka odczytu nie została uruchomiona.');
    return window[globalName];
  }
  async function readInvoice(file, kind) {
    if (!file) return;
    invoiceImport = {
      kind,
      fileName: file.name,
      message: 'Analizuję dokument…',
      rows: [],
      text: '',
      parties: {},
    };
    tab = 'items';
    render();
    try {
      let text = '';
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        const pdfjs = await loadScript(
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
          'pdfjsLib',
        );
        pdfjs.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p),
            tc = await page.getTextContent(),
            ys = [];
          for (const it of tc.items) {
            if (!it.str?.trim()) continue;
            const y = it.transform?.[5] || 0;
            let row = ys.find((r) => Math.abs(r.y - y) < 3);
            if (!row) {
              row = { y, parts: [] };
              ys.push(row);
            }
            row.parts.push({ x: it.transform?.[4] || 0, s: it.str.trim() });
          }
          text +=
            ys
              .sort((a, b) => b.y - a.y)
              .map((r) =>
                r.parts
                  .sort((a, b) => a.x - b.x)
                  .map((x) => x.s)
                  .join(' '),
              )
              .join('\n') + '\n';
        }
        if (!text.trim() || !parseInvoiceRows(text).length) {
          invoiceImport.message =
            'PDF nie ma czytelnych pozycji tekstowych. Uruchamiam rozpoznawanie obrazu stron…';
          render();
          const tesseract = await loadScript(
              'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
              'Tesseract',
            ),
            worker = await tesseract.createWorker('pol+eng');
          try {
            let ocr = '';
            for (let p = 1; p <= pdf.numPages; p++) {
              const page = await pdf.getPage(p),
                viewport = page.getViewport({ scale: 1.6 }),
                canvas = document.createElement('canvas');
              canvas.width = viewport.width;
              canvas.height = viewport.height;
              await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
              ocr += (await worker.recognize(canvas)).data.text + '\n';
            }
            text = ocr || text;
          } finally {
            await worker.terminate();
          }
        }
      } else if (file.type.startsWith('image/')) {
        invoiceImport.message = 'Rozpoznaję tekst na obrazie…';
        render();
        const tesseract = await loadScript(
            'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
            'Tesseract',
          ),
          worker = await tesseract.createWorker('pol+eng');
        try {
          text = (await worker.recognize(file)).data.text || '';
        } finally {
          await worker.terminate();
        }
      } else throw Error('Wybierz PDF albo obraz faktury / zamówienia.');
      invoiceImport.text = text;
      invoiceImport.parties = extractParties(text, kind);
      invoiceImport.rows = parseInvoiceRows(text);
      invoiceImport.message = invoiceImport.rows.length
        ? `Odczytano ${invoiceImport.rows.length} potencjalnych pozycji. Dopasowanie ze słownika uzupełniło dostępne dane; przejrzyj pola przed dodaniem.`
        : 'Odczytano dokument, ale parser nie wykrył pozycji. Możesz poprawić tekst lub dodać pozycje ręcznie.';
      render();
    } catch (error) {
      invoiceImport.message = `Odczyt nie powiódł się: ${error.message}`;
      render();
    }
  }
  function extractParties(text, kind) {
    const lines = String(text || '')
        .split(/\r?\n/)
        .map((x) => x.replace(/\s+/g, ' ').trim())
        .filter(Boolean),
      after = (re) => {
        const i = lines.findIndex((x) => re.test(x));
        if (i < 0) return '';
        const inline = lines[i]
          .replace(re, '')
          .replace(/^\s*[:\-]?\s*/, '')
          .trim();
        return (
          inline ||
          lines
            .slice(i + 1, i + 3)
            .find((x) => x && !/^(nip|regon|vat|tel|e-?mail|adres|ul\.)/i.test(x)) ||
          ''
        );
      },
      ref =
        lines.find((x) =>
          /(faktura|zamówienie|order|invoice)\s*(vat)?\s*(nr|no\.?|#)?\s*[:#-]?\s*[A-Z0-9\/-]{3,}/i.test(
            x,
          ),
        ) || '';
    return {
      sender: after(/^(sprzedawca|dostawca|seller|supplier)\b/i),
      recipient: after(/^(nabywca|odbiorca|buyer|customer)\b/i),
      src_ref: ref,
      po_no: after(/^(zamówienie klienta|customer p\.?o\.?|purchase order)\b/i),
    };
  }
  function parseInvoiceRows(text) {
    const rows = [],
      units =
        '(?:szt(?:\\.|uki)?|pcs?|kg|kart(?:on(?:y|ów)?)?|opak(?:owanie)?|m|mb|l|rol(?:ka|ki)?)';
    const parseQty = (s) => {
      let v = String(s || '').replace(/[\s\u00a0]/g, '');
      const comma = v.lastIndexOf(','),
        dot = v.lastIndexOf('.');
      if (comma >= 0 && dot >= 0) {
        const decimal = comma > dot ? ',' : '.',
          thousands = decimal === ',' ? '.' : ',';
        v = v.split(thousands).join('').replace(decimal, '.');
      } else if (comma >= 0) v = v.replace(/\./g, '').replace(',', '.');
      else if ((v.match(/\./g) || []).length > 1) v = v.replace(/\./g, '');
      else if (/\.\d{3}$/.test(v)) v = v.replace('.', '');
      const q = Number(v);
      return Number.isFinite(q) ? q : 0;
    };
    const add = (name, qty, unit, tail = '') => {
      name = String(name || '')
        .trim()
        .replace(/^\d{1,3}[.)]?\s+/, '')
        .replace(/\s+/g, ' ');
      const ean =
          (name.match(/\b(?:\d{13}|\d{8})\b/) || [])[0] ||
          (tail.match(/\b(?:\d{13}|\d{8})\b/) || [])[0] ||
          '',
        skuMatch = name.match(/\b[A-Z0-9][A-Z0-9-]{2,}\b/),
        sku = skuMatch?.[0] || '';
      if (ean) name = name.replace(ean, '').trim();
      const qtyNum = parseQty(qty);
      if (!name || !Number.isFinite(qtyNum) || qtyNum <= 0) return;
      const r = {
        selected: true,
        name,
        sku,
        qty: qtyNum,
        unit: /kg/i.test(unit)
          ? 'kg'
          : /kart/i.test(unit)
            ? 'karton'
            : /opak/i.test(unit)
              ? 'opak'
              : 'szt',
        ean,
      };
      updateDictionaryMatch(r);
      if (r.match) r.name = r.match.Produkt || r.name;
      rows.push(r);
    };
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.replace(/\s+/g, ' ').trim();
      if (
        !line ||
        /^(lp\.?|poz\.?|ilość|ilosc|produkt|nazwa|razem|suma|netto|brutto|stawka|wartość|wartosc|cena|vat|ean|sku)\b/i.test(
          line,
        )
      )
        continue;
      let m = line.match(
        new RegExp(
          '^(?:[0-9]{1,3}[.)]?\\s+)?(.+?)\\s+([0-9][0-9\\s.,]*?)\\s*(' + units + ')\\.?$',
          'i',
        ),
      );
      if (!m) {
        const nums = [
          ...line.matchAll(/(?:^|\s)(\d+(?:[ ,.\u00a0]\d{3})*(?:[,.]\d{1,3})?)(?=\s|$)/g),
        ];
        if (nums.length) {
          const q = nums.at(-1),
            before = line.slice(0, q.index).trim(),
            after = line.slice(q.index + q[0].length).trim(),
            unit =
              (after.match(new RegExp('^(' + units + ')\\b', 'i')) || [])[1] ||
              (line.match(/\b(kg|szt\.?|pcs?|kart\.?|opak\.?)\b/i) || [])[1] ||
              'szt';
          if (
            before.length >= 3 &&
            !/^(razem|suma|netto|brutto|vat|do zapłaty|do zaplaty)/i.test(before)
          )
            m = [null, before, q[1], unit];
        }
      }
      if (m) add(m[1], m[2], m[3], line);
    }
    const seen = new Set();
    return rows.filter((r) => {
      const k = [r.name.toLowerCase(), r.qty, r.unit, r.ean].join('|');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  function updateDictionaryMatch(r) {
    const lower = (s) =>
        String(s || '')
          .toLocaleLowerCase('pl')
          .trim(),
      d = state.dict.find(
        (x) =>
          (r.ean &&
            [x.EAN_P, x.EAN_D, x.EAN_MC].some(
              (e) => String(e || '').trim() === String(r.ean).trim(),
            )) ||
          (r.sku && lower(x.SKU) === lower(r.sku)) ||
          lower(x.Produkt) === lower(r.name) ||
          (lower(r.name).includes(lower(x.Produkt)) && lower(x.Produkt).length > 4),
      );
    r.match = d || null;
    r.filled = d
      ? ['SKU', 'EAN', 'LOT', 'opakowanie', 'masa'].filter((k) =>
          k === 'SKU'
            ? Boolean(d.SKU)
            : k === 'EAN'
              ? Boolean(d.EAN_P || d.EAN_D || d.EAN_MC)
              : k === 'LOT'
                ? Boolean(d.LOT)
                : k === 'opakowanie'
                  ? Boolean(d.SztMC)
                  : Boolean(d.MasaMC || d.MasaBrMC),
        )
      : [];
  }
  function applyInvoice() {
    if (!invoiceImport) return;
    for (const [k, v] of Object.entries(invoiceImport.parties || {})) {
      if (v && ['sender', 'recipient', 'src_ref', 'po_no'].includes(k)) doc[k] = v;
    }
    for (const r of invoiceImport.rows.filter((x) => x.selected && x.name.trim())) {
      const d = r.match || {},
        unit = String(r.unit || 'szt').toLowerCase(),
        isCarton = /kart|opak/.test(unit),
        isPiece = /szt|pcs/.test(unit),
        isKg = /kg/.test(unit),
        qty = n(r.qty),
        pieces = isPiece ? qty : isCarton && n(d.SztMC) > 0 ? qty * n(d.SztMC) : isKg ? 0 : qty,
        cartons = isCarton
          ? qty
          : isPiece && n(d.SztMC) > 0
            ? Math.ceil(qty / n(d.SztMC))
            : isKg
              ? 0
              : 1;
      doc.items.push({
        id: uid(),
        Produkt: d.Produkt || r.name,
        SKU: d.SKU || r.sku || '',
        EAN_P: d.EAN_P || r.ean || '',
        EAN_D: d.EAN_D || '',
        EAN_MC: d.EAN_MC || '',
        LOT: d.LOT || '',
        Sztuki: pieces,
        Jedn: d.Jedn || (isKg ? 'kg' : 'szt'),
        Kartony: cartons,
        Masa: isKg ? qty : Math.round(cartons * n(d.MasaMC) * 1000) / 1000,
        MasaBr: isKg ? qty : Math.round(cartons * n(d.MasaBrMC) * 1000) / 1000,
        SztMC: n(d.SztMC),
        MasaMC: n(d.MasaMC),
        MasaBrMC: n(d.MasaBrMC),
        KartAuto: true,
        ImportSource: invoiceImport.kind,
      });
    }
    save();
    flash = `Dodano pozycje z ${invoiceImport.kind === 'order' ? 'zamówienia' : 'faktury'} i uzupełniono pola dostępne w słowniku. Sprawdź ręcznie pozycje oznaczone brakami.`;
    invoiceImport = null;
    render();
  }
  function mergeDict(rows) {
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') continue;
      const key = String(raw.SKU || raw.EAN_P || raw.Produkt || '')
        .trim()
        .toLowerCase();
      if (!key) continue;
      const i = state.dict.findIndex(
        (x) =>
          String(x.SKU || x.EAN_P || x.Produkt || '')
            .trim()
            .toLowerCase() === key,
      );
      if (i < 0) state.dict.push({ ...raw });
      else state.dict[i] = { ...state.dict[i], ...raw };
    }
    save();
  }
  function download(name, blob) {
    const a = document.createElement('a'),
      url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const filename = (prefix) => `${prefix}_${cleanName(doc.number)}.pdf`;
  const pdfReady = () => {
    if (!doc.recipient || !doc.items.length) {
      flash = 'Uzupełnij odbiorcę i dodaj przynajmniej jedną pozycję.';
      render();
      return false;
    }
    return true;
  };
  async function makePdf(title, orientation = 'p') {
    await loadVendorAsset('jspdf');
    const { jsPDF } = window.jspdf,
      pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    pdfFont = 'helvetica';
    try {
      const response = await fetch('./vendor/bobina-font.ttf');
      if (response.ok) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        pdf.addFileToVFS('packing.ttf', btoa(binary));
        pdf.addFont('packing.ttf', 'Packing', 'normal');
        pdf.addFont('packing.ttf', 'Packing', 'bold');
        pdfFont = 'Packing';
        pdf.setFont(pdfFont);
      }
    } catch {
      warnOptional('packing-list: opcjonalna operacja nie powiodła się.');
    }
    return pdf;
  }
  function setPdfFont(pdf, size = 9, bold = false, color = [28, 49, 77]) {
    pdf.setFont(pdfFont, bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
  }
  function pdfHeader(pdf, title) {
    const w = pdf.internal.pageSize.getWidth();
    pdf.setFillColor(20, 59, 101);
    pdf.rect(0, 0, w, 29, 'F');
    setPdfFont(pdf, 9, true, [225, 237, 251]);
    pdf.text(String(doc.sender || 'EMBURN').toUpperCase(), 13, 9);
    setPdfFont(pdf, 19, true, [255, 255, 255]);
    pdf.text(title, 13, 20);
    return 36;
  }
  function pdfFooter(pdf) {
    const pages = pdf.getNumberOfPages(),
      w = pdf.internal.pageSize.getWidth(),
      h = pdf.internal.pageSize.getHeight();
    for (let i = 1; i <= pages; i++) {
      pdf.setPage(i);
      pdf.setDrawColor(202, 216, 231);
      pdf.line(13, h - 13, w - 13, h - 13);
      setPdfFont(pdf, 7, false, [95, 119, 145]);
      pdf.text(`Packing List ${doc.number} · ${doc.recipient || ''}`, 13, h - 8);
      pdf.text(`Strona ${i} / ${pages}`, w - 13, h - 8, { align: 'right' });
    }
  }
  function pairTable(pdf, head, rows, y, widths = null) {
    const margin = 13,
      totalW = pdf.internal.pageSize.getWidth() - 26,
      cols = head.length,
      base = widths
        ? head.map((_, i) => widths[i]?.cellWidth || totalW / cols)
        : head.map(() => totalW / cols),
      sum = base.reduce((a, b) => a + b, 0),
      ws = base.map((x) => (x * totalW) / sum),
      lineH = 3.3,
      drawHead = () => {
        pdf.setFillColor(20, 59, 101);
        pdf.rect(margin, y, totalW, 8, 'F');
        let xx = margin;
        head.forEach((v, i) => {
          setPdfFont(pdf, 6.6, true, [255, 255, 255]);
          pdf.text(String(v), xx + 1.5, y + 5.3, { maxWidth: ws[i] - 3 });
          xx += ws[i];
        });
        y += 8;
      };
    drawHead();
    rows.forEach((row, ri) => {
      let cells = row.map((v, i) => pdf.splitTextToSize(String(v ?? '—'), Math.max(8, ws[i] - 3)));
      let lines = Math.max(...cells.map((a) => a.length), 1),
        rh = Math.max(6, lines * lineH + 2);
      if (y + rh > 276) {
        pdf.addPage();
        y = 18;
        drawHead();
      }
      pdf.setFillColor(ri % 2 ? 255 : 245, ri % 2 ? 255 : 249, ri % 2 ? 255 : 253);
      pdf.setDrawColor(204, 218, 233);
      pdf.rect(margin, y, totalW, rh, 'FD');
      let xx = margin;
      cells.forEach((ls, i) => {
        setPdfFont(pdf, 6.5, false, [32, 53, 79]);
        pdf.text(ls, xx + 1.5, y + 3.6, { lineHeightFactor: 1.05, maxWidth: ws[i] - 3 });
        xx += ws[i];
        if (i < head.length - 1) pdf.line(xx, y, xx, y + rh);
      });
      y += rh;
    });
    return y + 4;
  }
  async function packingPdf() {
    const pdf = await makePdf('Packing List'),
      w = pdf.internal.pageSize.getWidth();
    let y = pdfHeader(pdf, `Packing List ${doc.number}`);
    const s = summary();
    setPdfFont(pdf, 8, false, [92, 113, 139]);
    pdf.text(
      `Status: ${doc.status} · dostawa: ${doc.delivery_type} · język: ${doc.language}`,
      13,
      y,
    );
    y += 6;
    y = pairTable(
      pdf,
      ['PALETY', 'KARTONY', 'SZTUKI', 'MASA NETTO [KG]'],
      [[fmt(s.pallets), fmt(s.cartons), fmt(s.pieces), fmt(s.net)]],
      y,
    );
    y += 2;
    const seller = doc.seller || {};
    y = pairTable(
      pdf,
      ['Sprzedający', 'Dane'],
      [
        ['Nazwa', doc.sender],
        ['Osoby', seller.persons],
        [
          'Adres',
          [seller.street, [seller.zip, seller.city].filter(Boolean).join(' ')]
            .filter(Boolean)
            .join(', '),
        ],
        ['NIP', seller.nip],
        ['E-mail', seller.email],
        ['Telefon', seller.phone],
        ['EORI', seller.eori],
        ['Numer REX', seller.rex],
        ['Handlowiec', doc.salesperson],
      ].filter((x) => x[1]),
      y,
    );
    y = pairTable(
      pdf,
      ['Klient', 'Dane'],
      [
        ['Nazwa', doc.recipient],
        [
          'Adres',
          [
            doc.recipient_address,
            [doc.recipient_zip, doc.recipient_city].filter(Boolean).join(' '),
            doc.recipient_country,
          ]
            .filter(Boolean)
            .join(', '),
        ],
        ['Miejsce dostawy', doc.delivery_place],
        ['Osoba kontaktowa', doc.recipient_contact],
        ['Telefon', doc.recipient_phone],
        ['E-mail', doc.recipient_email],
        ['VAT', doc.recipient_vat],
        ['SIRET', doc.recipient_siret],
        ['EORI', doc.recipient_eori],
      ].filter((x) => x[1]),
      y,
    );
    if (y > 225) {
      pdf.addPage();
      y = pdfHeader(pdf, 'Dane dokumentu');
    }
    y = pairTable(
      pdf,
      ['Pole', 'Wartość'],
      [
        ['Przewoźnik', doc.carrier],
        ['Nr listu przewozowego', doc.waybill],
        ['Data utworzenia', doc.created_at],
        ['Data wysyłki', doc.sent_at],
        ['Planowana dostawa', doc.planned_delivery],
        ['Dokument źródłowy', doc.src_ref],
        ['Nr zamówienia klienta', doc.po_no],
        ['Spakował', doc.packed_by],
        ['Sprawdził', doc.checked_by],
        ['Pozostałe do wysłania', doc.balance],
      ].filter((x) => x[1]),
      y,
    );
    if (y > 225) {
      pdf.addPage();
      y = pdfHeader(pdf, 'Pozycje');
    }
    y = pairTable(
      pdf,
      ['Lp', 'Produkt', 'SKU', 'LOT', 'Szt.', 'J.m.', 'Kart.', 'Netto kg', 'Brutto kg'],
      doc.items.map((x, i) => [
        i + 1,
        x.Produkt,
        x.SKU,
        x.LOT,
        fmt(x.Sztuki),
        x.Jedn,
        fmt(x.Kartony),
        fmt(x.Masa),
        fmt(x.MasaBr),
      ]),
      y,
      { 0: { cellWidth: 8 }, 1: { cellWidth: 42 }, 2: { cellWidth: 20 }, 3: { cellWidth: 18 } },
    );
    y = pairTable(
      pdf,
      ['Lp', 'Produkt', 'EAN produktu', 'EAN display', 'EAN master case'],
      doc.items.map((x, i) => [i + 1, x.Produkt, x.EAN_P, x.EAN_D, x.EAN_MC]),
      y,
    );
    if (y > 225) {
      pdf.addPage();
      y = pdfHeader(pdf, 'Palety i kompletacja');
    }
    y = pairTable(
      pdf,
      ['Paleta', 'Produkt', 'Kartony', 'Status'],
      doc.pallets.flatMap((p, i) =>
        palletLines(p).map(({ item, line }) => [
          `${i + 1} / ${doc.pallets.length}`,
          `${itemName(item)}${line.vid ? ' · ' + line.vid : ''}`,
          fmt(line.cartons),
          p.status,
        ]),
      ),
      y,
    );
    y += 9;
    if (y > 260) {
      pdf.addPage();
      y = pdfHeader(pdf, 'Podpisy');
    }
    pdf.setDrawColor(24, 43, 65);
    pdf.line(13, y, 92, y);
    pdf.line(w - 92, y, w - 13, y);
    setPdfFont(pdf, 8, false, [95, 119, 145]);
    pdf.text('Wydał (data, podpis)', 13, y + 5);
    pdf.text('Odebrał (data, podpis)', w - 92, y + 5);
    if (doc.pod?.at || doc.pod?.by) {
      y += 16;
      setPdfFont(pdf, 8, true);
      pdf.text('Potwierdzenie odbioru', 13, y);
      setPdfFont(pdf, 8, false);
      pdf.text(`${doc.pod.at || ''} · ${doc.pod.by || ''} · ${doc.pod.note || ''}`, 13, y + 5);
    }
    pdfFooter(pdf);
    return pdf;
  }
  function drawBarcode(pdf, code, x, y, width, height) {
    // Code 128-B: rzeczywisty kod kreskowy, bez zależności sieciowej.
    const patterns = [
      '212222',
      '222122',
      '222221',
      '121223',
      '121322',
      '131222',
      '122213',
      '122312',
      '132212',
      '221213',
      '221312',
      '231212',
      '112232',
      '122132',
      '122231',
      '113222',
      '123122',
      '123221',
      '223211',
      '221132',
      '221231',
      '213212',
      '223112',
      '312131',
      '311222',
      '321122',
      '321221',
      '312212',
      '322112',
      '322211',
      '212123',
      '212321',
      '232121',
      '111323',
      '131123',
      '131321',
      '112313',
      '132113',
      '132311',
      '211313',
      '231113',
      '231311',
      '112133',
      '112331',
      '132131',
      '113123',
      '113321',
      '133121',
      '313121',
      '211331',
      '231131',
      '213113',
      '213311',
      '213131',
      '311123',
      '311321',
      '331121',
      '312113',
      '312311',
      '332111',
      '314111',
      '221411',
      '431111',
      '111224',
      '111422',
      '121124',
      '121421',
      '141122',
      '141221',
      '112214',
      '112412',
      '122114',
      '122411',
      '142112',
      '142211',
      '241211',
      '221114',
      '413111',
      '241112',
      '134111',
      '111242',
      '121142',
      '121241',
      '114212',
      '124112',
      '124211',
      '411212',
      '421112',
      '421211',
      '212141',
      '214121',
      '412121',
      '111143',
      '111341',
      '131141',
      '114113',
      '114311',
      '411113',
      '411311',
      '113141',
      '114131',
      '311141',
      '411131',
      '211412',
      '211214',
      '211232',
      '2331112',
    ];
    const vals = [...code].map((c) => c.charCodeAt(0) - 32);
    let checksum = 104;
    vals.forEach((v, i) => (checksum += v * (i + 1)));
    const seq = [104, ...vals, checksum % 103, 106].map((v) => patterns[v]);
    const total = seq.reduce((a, s) => a + [...s].reduce((x, z) => x + Number(z), 0), 0),
      scale = width / total;
    let pos = x,
      black = true;
    pdf.setFillColor(0, 0, 0);
    for (const pat of seq)
      for (const d of pat) {
        const ww = Number(d) * scale;
        if (black) pdf.rect(pos, y, ww, height, 'F');
        pos += ww;
        black = !black;
      }
  }
  async function labelPdfFor(index, shouldSave = true, pdf = null) {
    pdf = pdf || (await makePdf(`Etykieta palety ${index + 1}`));
    if (pdf.internal.getNumberOfPages() > 1 || index > 0) pdf.addPage();
    const p = doc.pallets[index],
      lines = palletLines(p);
    let y = pdfHeader(pdf, `PALETA · ${index + 1} / ${doc.pallets.length}`),
      w = pdf.internal.pageSize.getWidth();
    setPdfFont(pdf, 9, true, [95, 119, 145]);
    pdf.text('DATA WYSYŁKI', w - 13, y - 25, { align: 'right' });
    setPdfFont(pdf, 19, true, [20, 59, 101]);
    pdf.text(doc.sent_at || doc.planned_delivery || '—', w - 13, y - 15, { align: 'right' });
    setPdfFont(pdf, 24, true, [20, 59, 101]);
    pdf.text(doc.recipient || 'Odbiorca', 13, y + 7);
    y += 16;
    setPdfFont(pdf, 8, true, [95, 119, 145]);
    pdf.text('MIEJSCE DOSTAWY', 13, y);
    y += 6;
    setPdfFont(pdf, 13, false, [31, 48, 70]);
    const address =
      doc.delivery_place ||
      [
        doc.recipient_address,
        [doc.recipient_zip, doc.recipient_city].filter(Boolean).join(' '),
        doc.recipient_country,
      ]
        .filter(Boolean)
        .join(', ');
    pdf.text(pdf.splitTextToSize(address || '—', w - 26), 13, y);
    y += Math.max(14, pdf.splitTextToSize(address || '—', w - 26).length * 6);
    pdf.setDrawColor(202, 216, 231);
    pdf.line(13, y, w - 13, y);
    y += 9;
    setPdfFont(pdf, 8, true, [95, 119, 145]);
    pdf.text('NADAWCA', 13, y);
    y += 6;
    setPdfFont(pdf, 12, false, [31, 48, 70]);
    pdf.text(doc.sender || '—', 13, y);
    y += 12;
    const bx = 13,
      bw = w - 26,
      bh = Math.min(110, Math.max(72, lines.length * 25 + 56));
    pdf.setFillColor(237, 244, 251);
    pdf.rect(bx, y, bw, bh, 'F');
    setPdfFont(pdf, 8, true, [95, 119, 145]);
    pdf.text(
      `ZAWARTOŚĆ PALETY · ${lines.length === 1 ? 'pozycja 1' : 'pozycji ' + lines.length}`,
      bx + 6,
      y + 9,
    );
    y += 16;
    for (const { item, line } of lines) {
      setPdfFont(pdf, 15, true, [23, 39, 62]);
      pdf.text(pdf.splitTextToSize(item.Produkt || 'Pozycja', bw - 12)[0], bx + 6, y);
      y += 9;
      pdf.setFillColor(255, 255, 255);
      for (let k = 0; k < 3; k++) pdf.rect(bx + 6 + (k * (bw - 12)) / 3, y, (bw - 18) / 3, 22, 'F');
      const unitPieces = n(item.Sztuki) / Math.max(1, n(item.Kartony));
      const qty = Math.round(unitPieces * n(line.cartons));
      const weight =
        Math.round((n(item.Masa) / Math.max(1, n(item.Kartony))) * n(line.cartons) * 100) / 100;
      [
        ['KARTONY', fmt(line.cartons)],
        ['ILOŚĆ [SZT]', fmt(qty)],
        ['MASA [KG]', fmt(weight)],
      ].forEach(([l, v], k) => {
        const xx = bx + 10 + (k * (bw - 12)) / 3;
        setPdfFont(pdf, 7, true, [95, 119, 145]);
        pdf.text(l, xx, y + 7);
        setPdfFont(pdf, 17, true, [20, 59, 101]);
        pdf.text(v, xx, y + 18);
      });
      y += 29;
      setPdfFont(pdf, 7, true, [95, 119, 145]);
      pdf.text('SKU', bx + 6, y);
      pdf.text('LOT', bx + bw / 2, y);
      setPdfFont(pdf, 12, true, [31, 48, 70]);
      pdf.text(item.SKU || '—', bx + 6, y + 7);
      pdf.text(item.LOT || '—', bx + bw / 2, y + 7);
      y += 13;
      const eans = [
        ['EAN PRODUKTU', item.EAN_P],
        ['EAN DISPLAY', item.EAN_D],
        ['EAN MASTER CASE', item.EAN_MC],
      ].filter((x) => x[1]);
      eans.forEach((e, k) => {
        const xx = bx + 6 + (k * (bw - 12)) / 3;
        setPdfFont(pdf, 6, true, [95, 119, 145]);
        pdf.text(e[0], xx, y);
        setPdfFont(pdf, 8, true, [31, 48, 70]);
        pdf.text(String(e[1]), xx, y + 5);
      });
      y += 12;
    }
    const code = `${doc.number}-${String(index + 1).padStart(3, '0')}`;
    drawBarcode(pdf, code, 13, 255, w - 26, 20);
    setPdfFont(pdf, 11, true, [31, 48, 70]);
    pdf.text(code, w / 2, 280, { align: 'center' });
    pdf.setDrawColor(202, 216, 231);
    pdf.line(13, 287, w - 13, 287);
    setPdfFont(pdf, 8, true, [31, 48, 70]);
    pdf.text(`Przewoźnik: ${doc.carrier || '—'}`, 13, 293);
    setPdfFont(pdf, 8, false, [95, 119, 145]);
    pdf.text(`Dok. źródłowy: ${doc.src_ref || '—'}`, w - 13, 293, { align: 'right' });
    if (shouldSave) pdf.save(filename(`etykieta_palety_${String(index + 1).padStart(2, '0')}`));
    return pdf;
  }
  async function downloadLabel(index) {
    if (!pdfReady()) return;
    if (!doc.pallets[index]) return;
    await labelPdfFor(index);
    flash = `Pobrano etykietę palety ${index + 1}.`;
    render();
  }
  async function downloadAllLabels() {
    if (!pdfReady()) return;
    if (!doc.pallets.length) {
      flash = 'Dodaj co najmniej jedną paletę.';
      render();
      return;
    }
    const pdf = await makePdf('Etykiety palet');
    for (let i = 0; i < doc.pallets.length; i++) await labelPdfFor(i, false, pdf);
    pdf.save(filename('etykiety_palet'));
    flash = `Pobrano PDF etykiet palet: ${doc.pallets.length} palet.`;
    render();
  }
  async function downloadPackingPdf() {
    if (!pdfReady()) return;
    const pdf = await packingPdf();
    pdf.save(filename('packing_list'));
    flash = 'Pobrano profesjonalny Packing List PDF.';
    render();
  }
  function downloadTabular(kind) {
    if (!doc.items.length) {
      flash = 'Dodaj pozycję przed eksportem.';
      render();
      return;
    }
    const rows = doc.items.map((x) => [
      x.Produkt,
      x.SKU,
      x.EAN_P,
      x.EAN_D,
      x.EAN_MC,
      x.LOT,
      x.Sztuki,
      x.Jedn,
      x.Kartony,
      x.Masa,
      x.MasaBr,
    ]);
    const headers = [
      'Produkt',
      'SKU',
      'EAN produktu',
      'EAN display',
      'EAN master case',
      'LOT',
      'Sztuki',
      'J.m.',
      'Kartony',
      'Masa netto kg',
      'Masa brutto kg',
    ];
    if (kind === 'myraben') {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([myRabenHeaders, myRabenRow(doc, summary())]),
        'Zlecenia',
      );
      XLSX.writeFile(wb, 'myraben_zlecenie_' + cleanName(doc.number) + '.xlsx');
    } else if ((kind === 'xlsx' || kind === 'ods') && window.XLSX) {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([headers, ...rows]), 'Pozycje');
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([
          ['Numer', doc.number],
          ['Odbiorca', doc.recipient],
          ['Data wysyłki', doc.sent_at],
          ['Przewoźnik', doc.carrier],
        ]),
        'Dokument',
      );
      XLSX.writeFile(wb, 'packing_list_' + cleanName(doc.number) + '.' + kind, { bookType: kind });
    } else if (kind === 'xml') {
      const tag = (s) =>
          String(s)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^A-Za-z0-9_]+/g, '_') || 'Pole',
        val = (v) =>
          String(v ?? '').replace(
            /[&<>"']/g,
            (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c],
          );
      const body = `<?xml version="1.0" encoding="UTF-8"?>\n<PackingList numer="${val(doc.number)}" odbiorca="${val(doc.recipient)}">\n${doc.items.map((x) => `  <Pozycja>${headers.map((h, i) => `<${tag(h)}>${val([x.Produkt, x.SKU, x.EAN_P, x.EAN_D, x.EAN_MC, x.LOT, x.Sztuki, x.Jedn, x.Kartony, x.Masa, x.MasaBr][i])}</${tag(h)}>`).join('')}</Pozycja>`).join('\n')}\n</PackingList>`;
      download(
        `packing_list_${cleanName(doc.number)}.xml`,
        new Blob([body], { type: 'application/xml' }),
      );
    } else {
      const body = [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'))
        .join('\r\n');
      download(
        `packing_list_${cleanName(doc.number)}.csv`,
        new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' }),
      );
    }
    flash = `Eksport ${kind.toUpperCase()} zakończony.`;
    render();
  }
  async function action(name) {
    if (name === 'legacy-import') {
      if (!confirm('Przenieść brakujące dokumenty i słownik z tej przeglądarki do wspólnej bazy?'))
        return;
      try {
        const x = JSON.parse(localStorage.getItem('emburn-mes-2-demo-packing-list-v1') || '{}');
        for (const d of Array.isArray(x.docs) ? x.docs : [])
          if (d?.number && !state.docs.some((y) => y.number === d.number)) state.docs.push(d);
        if (Array.isArray(x.dict)) mergeDict(x.dict);
        if (!sharedSeller && x.seller) {
          sharedSeller = x.seller;
          state.seller = x.seller;
        }
        if (!state.cap && n(x.cap)) state.cap = n(x.cap);
        if (
          x.current?.number &&
          confirm('Wczytać również lokalny bieżący dokument jako swój szkic?')
        )
          doc = {
            ...baseDoc(),
            ...x.current,
            items: Array.isArray(x.current.items) ? x.current.items : [],
            pallets: Array.isArray(x.current.pallets) ? x.current.pallets : [],
          };
        legacyAvailable = false;
        save();
        flash = 'Przenoszenie danych do bazy…';
        render();
      } catch (error) {
        flash = 'Nie udało się przenieść danych: ' + error.message;
        render();
      }
    } else if (name === 'save') {
      const snapshot = { ...structuredClone(doc), saved_at: new Date().toISOString() },
        i = state.docs.findIndex((x) => x.number === doc.number);
      if (i < 0) state.docs.push(snapshot);
      else state.docs[i] = snapshot;
      save();
      flash = 'Zapisywanie dokumentu do archiwum…';
      render();
    } else if (name === 'pdf') await downloadPackingPdf();
    else if (name === 'labels') await downloadAllLabels();
    else if (['xlsx', 'ods', 'myraben', 'csv', 'xml'].includes(name)) {
      if (['xlsx', 'ods', 'myraben'].includes(name)) {
        try {
          await loadVendorAsset('xlsx');
        } catch (error) {
          flash = error.message || 'Nie udało się uruchomić eksportu arkusza.';
          render();
          return;
        }
      }
      downloadTabular(name);
    }
    else if (name === 'new') {
      doc = baseDoc();
      doc.seller = { ...state.seller };
      doc.sender = state.seller.name || doc.sender;
      tab = 'doc';
      save();
      render();
    } else if (name === 'add-item') {
      editItem = null;
      render();
    } else if (name === 'save-item') {
      const item = Object.fromEntries(
        [...root.querySelectorAll('[data-item]')].map((el) => [
          el.dataset.item,
          el.type === 'number' ? n(el.value) : el.value,
        ]),
      );
      if (!item.Produkt) {
        flash = 'Podaj nazwę produktu.';
        render();
        return;
      }
      if (editItem) {
        Object.assign(
          doc.items.find((x) => x.id === editItem),
          item,
        );
      } else doc.items.push({ id: uid(), ...item });
      editItem = null;
      save();
      render();
    } else if (name === 'cancel-item') {
      editItem = null;
      render();
    } else if (name === 'invoice-apply') applyInvoice();
    else if (name === 'invoice-cancel') {
      invoiceImport = null;
      render();
    } else if (name === 'invoice-parse') {
      invoiceImport.rows = parseInvoiceRows(invoiceImport.text);
      invoiceImport.message = `Ponownie przeanalizowano tekst: ${invoiceImport.rows.length} pozycji.`;
      render();
    } else if (name === 'add-pallet') {
      doc.pallets.push({
        status: 'oczekuje',
        type: 'EUR',
        len: 120,
        wid: 80,
        hgt: 0,
        tare: 25,
        lines: [],
      });
      save();
      tab = 'pallets';
      render();
    } else if (name === 'split-pallets') {
      const cap = n(root.querySelector('#pallet-cap')?.value);
      if (cap <= 0) {
        flash = 'Wpisz maksymalną liczbę kartonów na paletę.';
        render();
        return;
      }
      if (can('settings.manage')) state.cap = cap;
      doc.pallets = [];
      for (const item of doc.items) {
        let left = n(item.Kartony);
        while (left > 0) {
          const cartons = Math.min(cap, left);
          doc.pallets.push({
            status: 'oczekuje',
            type: 'EUR',
            len: 120,
            wid: 80,
            hgt: 0,
            tare: 25,
            lines: [{ id: item.id, vid: '', cartons }],
          });
          left -= cartons;
        }
      }
      save();
      render();
    } else if (name === 'received-now') {
      doc.pod = {
        ...(doc.pod || {}),
        at: new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16),
      };
      doc.ship_status = 'dostarczona';
      save();
      render();
    } else if (name === 'claim-pdf') {
      if (!pdfReady()) return;
      const pdf = await makePdf('Protokół reklamacyjny');
      const y = pdfHeader(pdf, `Reklamacja · ${doc.number}`);
      pairTable(
        pdf,
        ['Pole', 'Wartość'],
        [
          ['Odbiorca', doc.recipient],
          ['Przewoźnik', doc.carrier],
          ['Nr listu', doc.waybill],
          ...Object.entries(doc.claim || {})
            .filter(([, v]) => typeof v === 'string')
            .map(([k, v]) => [k, v]),
        ],
        y,
      );
      pdf.save(filename('reklamacja'));
      flash = 'Pobrano protokół reklamacyjny PDF.';
      render();
    } else if (name === 'save-seller') {
      state.seller = { ...doc.seller, name: doc.sender };
      sharedSeller = { ...state.seller };
      save();
      flash = 'Zapisano profil sprzedawcy dla nowych dokumentów.';
      render();
    } else if (name === 'dict-add') {
      const x = doc.items.at(-1);
      if (!x) {
        flash = 'Dodaj pozycję, aby zapisać ją w słowniku.';
      } else {
        mergeDict([{ ...x }]);
        flash = 'Zapisano pozycję w wspólnym słowniku.';
      }
      render();
    } else if (name === 'dict-export') {
      download(
        'packing-list-dictionary-v1.json',
        new Blob([JSON.stringify({ format: 'pl_dict', version: 1, dict: state.dict }, null, 2)], {
          type: 'application/json',
        }),
      );
    } else if (name === 'dict-paste') {
      const ta = root.querySelector('#dict-paste');
      ta.hidden = false;
      ta.focus();
    } else if (name === 'dict-paste-apply') {
      const ta = root.querySelector('#dict-paste'),
        rows = ta.value
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => {
            const c = line.split('\t');
            return {
              Produkt: c[0],
              SKU: c[1],
              EAN_P: c[2],
              EAN_D: c[3],
              EAN_MC: c[4],
              LOT: c[5],
              Jedn: c[6],
              SztMC: n(c[7]),
              MasaMC: n(c[8]),
              MasaBrMC: n(c[9]),
            };
          });
      mergeDict(rows);
      flash = `Zaimportowano ${rows.length} wierszy słownika.`;
      render();
    } else if (name === 'archive-export') {
      download(
        'packing-list-archive-v1.json',
        new Blob(
          [
            JSON.stringify(
              {
                format: 'pl_archive',
                version: 1,
                exported_at: new Date().toISOString(),
                app: 'Emburn MES 2.0',
                docs: state.docs,
              },
              null,
              2,
            ),
          ],
          { type: 'application/json' },
        ),
      );
    }
  }
  root.innerHTML = '<section class="panel">Pobieranie Packing List z bazy…</section>';
  try {
    await load();
    if (!current()) return;
    if (recoveryByUser.has(userId)) {
      blocked = true;
      flash =
        'Zachowano niezapisane zmiany z poprzedniego widoku. Pobierz kopię przed odświeżeniem.';
    }
    render();
    const handoff = sessionStorage.getItem('mes2-packing-handoff');
    if (handoff && !blocked) {
      sessionStorage.removeItem('mes2-packing-handoff');
      await importSource(new File([handoff], 'box-paleta.json', { type: 'application/json' }));
    }
  } catch (error) {
    if (current()) {
      root.innerHTML = `${moduleHeading('Packing List', null, 'Dokumenty wysyłkowe', 'DOKUMENTY · WYSYŁKI')}<section class="panel" role="alert">Nie udało się pobrać danych: ${esc(error.message)} <button id="packing-retry" class="button">Spróbuj ponownie</button></section>`;
      bindModuleLogout(root);
      root.querySelector('#packing-retry').onclick = () => mountPackingList(root);
    }
  }
  const beforeUnload = (e) => {
    if (pending || busy || recoveryByUser.has(userId)) {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', beforeUnload);
  const cleanup = setInterval(() => {
    if (!current() && !busy && (!pending || blocked)) {
      clearInterval(cleanup);
      window.removeEventListener('beforeunload', beforeUnload);
    }
  }, 5000);
  let refreshing = false;
  const lifecycle = setInterval(async () => {
    if (!current()) {
      if (!pending && !busy && !blocked) {
        clearInterval(lifecycle);
        clearInterval(cleanup);
        window.removeEventListener('beforeunload', beforeUnload);
      }
      return;
    }
    if (
      refreshing ||
      pending ||
      busy ||
      blocked ||
      editItem ||
      invoiceImport ||
      root.contains(document.activeElement) ||
      document.hidden
    )
      return;
    refreshing = true;
    try {
      const x = await client.request('rpc/mes2_packing_list_snapshot', {
        method: 'POST',
        body: {},
      });
      if (
        current() &&
        !pending &&
        !busy &&
        !blocked &&
        !root.contains(document.activeElement) &&
        (x.shared_version !== sharedVersion || x.draft_version !== draftVersion)
      ) {
        hydrate(x);
        render();
      }
      refreshRecovered(root);
    } catch {
      refreshFailed(root, 'Packing List');
    } finally {
      refreshing = false;
    }
  }, 30000);
}
