import { downloadToolAnchor } from './download.js?v=mes2-41';
// Widok przeniesiony z oryginalnego modułu narzędziowego.
export function mountView(shadow, storage, send, reset) {
  const host = globalThis.document.createElement('div');
  host.className = 'tool-body';
  host.innerHTML =
    '\n<header><div><h1>E-Order generator</h1><p>Elektroniczne potwierdzenia zamówień · dane firmowe</p></div><div><span class="pill" id="archiveCount">Archiwum: 0</span></div></header>\n<main class="wrap">\n<div id="message"></div>\n<section class="card"><h2>Nagłówek Pre-Orderu</h2><p class="note">Uzupełnij dane dokumentu. Zapis dokumentów w bazie MES.</p>\n<div class="grid"><div><label>Numer Pre-Orderu<input id="order_no"></label><label>Data zamówienia<input id="order_date" type="date"></label></div><div><label>Odbiorca / firma<input id="company"></label><label>Osoba kontaktowa<input id="recipient_name"></label><label>Kontakt (e-mail/telefon)<input id="contact"></label></div><div><label>Planowana data dostawy<input id="delivery_date" type="date"></label><label>Priorytet<select id="priority"><option>normalny</option><option>wysoki</option><option>pilny</option></select></label><label>Ulica i numer<input id="street"></label><div class="two"><label>Kod pocztowy<input id="postal"></label><label>Miasto<input id="city"></label></div><label>Kraj<input id="country"></label></div></div>\n<label>Uwagi do Pre-Orderu<textarea id="confirmation_note"></textarea></label><h3>Pola nagłówka uwzględniane w PDF</h3><div class="checks" id="headerChecks"></div><div class="actions"><button data-eoclick="saveHeader()">💾 Zapisz nagłówek</button><button class="secondary" data-eoclick="newPreorder()">➕ Utwórz kolejny Pre-Order</button></div></section>\n<section class="card"><h2>Dodaj pozycję</h2><p class="note">Pozycje można potem edytować, powielić albo usunąć.</p>\n<div class="grid"><div><label>Nazwa towaru / usługi<input id="product_name"></label><label>Produkt / typ<input id="product_type" placeholder="np. Box"></label><label>Klient<input id="order_channel"></label><label>SKU/EAN<input id="sku"></label><label>Seria<input id="series"></label><label>Partia<input id="batch"></label></div><div><label>Ilość<input id="qty_net" type="number" min="0" step="1" value="0" data-eoinput="updateCalc()"></label><label>Ilość w display<input id="qty_display_pieces" type="number" min="0" step="1" value="0"></label><label>Ilość w kartonie<input id="qty_carton" type="number" min="0" step="1" value="0" data-eoinput="updateCalc()"></label><label>Kartony na palecie<input id="qty_cartons_palette" type="number" min="0" step="1" value="0" data-eoinput="updateCalc()"></label><label>Displaye na palecie<input id="qty_displays_palette" type="number" min="0" step="1" value="0"></label><label>Kolor / nazwa papieru<input id="box_paper_color"></label><div class="calc" id="calculation">Ilość kartonów z zamówienia: 0<br>Rozbicie paletowe: Brak danych do wyliczenia</div></div><div><label>Kolor filtrów<input id="filter_color"></label><label>Ilość listków<input id="leaf_count" type="number" min="0" step="1" value="0"></label><label>Wymiary filtrów<input id="dimensions"></label><label>Inne kryteria<input id="criteria"></label><label>Uwagi pozycji<input id="item_notes"></label></div></div>\n<h3>Pola uwzględniane w PDF</h3><div class="checks" id="itemChecks"></div><div class="actions"><button data-eoclick="addItem()">➕ Dodaj pozycję do Pre-Orderu</button><button class="secondary" data-eoclick="clearItemForm()">Wyczyść formularz</button></div></section>\n<section class="card"><h2 id="itemsTitle">Pozycje Pre-Orderu (0)</h2><div id="itemsEmpty" class="note">Dodaj pierwszą pozycję do Pre-Orderu.</div><div id="itemsTable" class="tablewrap hidden"></div><div class="actions"><button data-eoclick="downloadPdf(\'pl\')">📄 Pobierz Pre-Order PDF (PL)</button><button class="secondary" data-eoclick="downloadPdf(\'en\')">📄 Pobierz Pre-Order PDF (EN)</button></div><p class="status">PDF EN ma angielskie nagłówki; opisy własne pozostają w języku wpisanym w formularzu.</p></section>\n<section class="card"><h2>Kopie i konsolidacja</h2><p class="note">Klon tworzy niezależną kopię bieżącego dokumentu, np. do reprintu. Konsolidacja łączy wybrane Pre-Ordery w nowy dokument zbiorczy; źródłowe dokumenty pozostają bez zmian.</p><div class="actions"><button data-eoclick="clonePreorder()">📑 Klonuj bieżący Pre-Order (reprint)</button></div><h3>Konsoliduj kilka zamówień</h3><p class="note">Zaznacz co najmniej dwa dokumenty, a następnie utwórz ich zbiorczą kopię.</p><div id="consolidationList"></div><div class="actions"><button data-eoclick="consolidatePreorders()">🔗 Utwórz zbiorczy Pre-Order</button></div></section>\n<section class="card"><h2>Archiwum Pre-Orderów</h2><p class="note">Eksport zachowuje całe archiwum. Import scala dane i nie nadpisuje istniejących dokumentów.</p><div class="actions"><button data-eoclick="exportArchive()">⬇️ Eksportuj całe archiwum (JSON)</button><label class="filelabel">📥 Importuj archiwum (JSON)<input id="importFile" type="file" accept="application/json" hidden data-eochange="importArchive(this.files[0])"></label></div><div id="archiveList"></div></section>\n</main>\n<dialog id="editDialog"><div class="modalBody"><button class="secondary close" data-eoclick="editDialog.close()">Zamknij</button><h2>Edytuj pozycję</h2><div id="editFields"></div><h3>Pola uwzględniane w PDF</h3><div class="checks" id="editChecks"></div><div class="actions"><button data-eoclick="saveEditedItem()">💾 Zapisz zmiany pozycji</button></div></div></dialog>\n';
  shadow.replaceChildren();
  const style = globalThis.document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('./e-order.css', import.meta.url).href;
  shadow.append(style, host);
  const nativeDocument = globalThis.document;
  const document = {
    getElementById: (id) => shadow.getElementById(id),
    querySelectorAll: (s) => shadow.querySelectorAll(s),
    createElement: (...args) => nativeDocument.createElement(...args),
  };
  const editDialog = document.getElementById('editDialog');

  const KEY = 'e-order-generator-offline-v1',
    allFields = [
      'order_channel',
      'product_type',
      'sku',
      'series',
      'batch',
      'filter_color',
      'leaf_count',
      'dimensions',
      'box_paper_color',
      'other_criteria',
      'qty_net',
      'qty_display_pieces',
      'qty_carton',
      'order_cartons',
      'qty_cartons_palette',
      'qty_displays_palette',
      'pallet_breakdown',
    ];
  const labels = {
    order_channel: 'Klient',
    product_type: 'Produkt / typ',
    sku: 'SKU/EAN',
    series: 'Seria',
    batch: 'Partia',
    filter_color: 'Kolor filtrów',
    leaf_count: 'Ilość listków',
    dimensions: 'Wymiary filtrów',
    box_paper_color: 'Kolor / nazwa papieru',
    other_criteria: 'Inne kryteria / uwagi',
    qty_net: 'Ilość',
    qty_display_pieces: 'Ilość w display',
    qty_carton: 'Ilość w kartonie',
    order_cartons: 'Ilość kartonów z zamówienia',
    qty_cartons_palette: 'Kartony na palecie',
    qty_displays_palette: 'Displaye na palecie',
    pallet_breakdown: 'Rozbicie paletowe',
  };
  const headerFields = {
    order_no: 'Numer Pre-Orderu',
    order_date: 'Data zamówienia',
    delivery_date: 'Planowana data dostawy',
    recipient: 'Odbiorca / kontakt',
    delivery_address: 'Adres dostawy',
    confirmation_note: 'Uwagi do Pre-Orderu',
  };
  let loadFailed = false,
    state = load(),
    editIndex = null;
  function uid() {
    return crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(16).slice(2, 10);
  }
  function iso() {
    return new Date().toISOString().slice(0, 10);
  }
  function todayPl() {
    return new Date().toLocaleDateString('pl-PL');
  }
  function blank() {
    let id = uid();
    return {
      id,
      created_at: new Date().toISOString(),
      meta: {
        order_no: 'PRE-' + id,
        order_date: iso(),
        delivery_date: '',
        priority: 'normalny',
        recipient: {},
        delivery_address: {},
        confirmation_note: '',
        included_header_fields: {},
      },
      items: [],
    };
  }
  function load() {
    try {
      let x = JSON.parse(storage.getItem(KEY));
      if (x && Array.isArray(x.preorders)) {
        if (!x.currentId || !x.preorders.some((p) => p.id === x.currentId))
          x.currentId = x.preorders[0]?.id;
        return x;
      }
    } catch {
      loadFailed = true;
    }
    let p = blank();
    return { preorders: [p], currentId: p.id };
  }
  function save() {
    storage.setItem(KEY, JSON.stringify(state));
    renderArchiveCount();
  }
  function current() {
    let p = state.preorders.find((x) => x.id === state.currentId);
    if (!p) {
      p = blank();
      state.preorders.push(p);
      state.currentId = p.id;
    }
    return p;
  }
  function val(id) {
    return document.getElementById(id).value.trim();
  }
  function n(id) {
    return Number(document.getElementById(id).value) || 0;
  }
  function message(text, type = 'good') {
    let x = document.getElementById('message');
    x.innerHTML = '<div class="' + type + '">' + esc(text) + '</div>';
    setTimeout(() => (x.innerHTML = ''), 4200);
  }
  function esc(x) {
    return String(x ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  }
  function checks(target, source, labelsMap) {
    document.getElementById(target).innerHTML = Object.entries(labelsMap)
      .map(
        ([k, l]) =>
          '<label><input type="checkbox" data-field="' +
          k +
          '" ' +
          (source?.[k] !== false ? 'checked' : '') +
          '>' +
          l +
          ' — PDF</label>',
      )
      .join('');
  }
  function readChecks(target) {
    let x = {};
    document
      .querySelectorAll('#' + target + ' input')
      .forEach((e) => (x[e.dataset.field] = e.checked));
    return x;
  }
  function formatNo(x) {
    return Number.isInteger(x) ? String(x) : String(x).replace('.', ',');
  }
  function calc(q, c, p) {
    if (!q || !c || !p)
      return { cartons: q && c ? q / c : 0, pallets: 0, text: 'Brak danych do wyliczenia' };
    let cartons = q / c,
      full = Math.floor(cartons / p),
      rest = cartons - full * p,
      word =
        full === 1
          ? 'paleta'
          : full % 10 >= 2 && full % 10 <= 4 && !(full % 100 >= 12 && full % 100 <= 14)
            ? 'palety'
            : 'palet';
    return {
      cartons,
      pallets: Math.ceil(cartons / p),
      text:
        full && rest
          ? full + ' ' + word + ' + ' + formatNo(rest) + ' kartonów'
          : full
            ? full + ' ' + word
            : formatNo(rest) + ' kartonów',
    };
  }
  function updateCalc() {
    let r = calc(n('qty_net'), n('qty_carton'), n('qty_cartons_palette'));
    document.getElementById('calculation').innerHTML =
      'Ilość kartonów z zamówienia: <b>' +
      formatNo(r.cartons) +
      '</b><br>Rozbicie paletowe: <b>' +
      r.text +
      '</b>';
  }
  function setup() {
    checks('headerChecks', current().meta.included_header_fields, headerFields);
    checks('itemChecks', null, labels);
    fillHeader();
    updateCalc();
    renderItems();
    renderArchive();
    renderArchiveCount();
  }
  function fillHeader() {
    let m = current().meta || {},
      r = m.recipient || {},
      a = m.delivery_address || {};
    for (let [id, v] of Object.entries({
      order_no: m.order_no || 'PRE-' + current().id,
      order_date: m.order_date || iso(),
      company: r.company || '',
      recipient_name: r.name || '',
      contact: r.contact || '',
      delivery_date: m.delivery_date || '',
      priority: m.priority || 'normalny',
      street: a.street || '',
      postal: a.postal_code || '',
      city: a.city || '',
      country: a.country || '',
      confirmation_note: m.confirmation_note || '',
    }))
      document.getElementById(id).value = v;
  }
  function saveHeader() {
    let p = current(),
      m = p.meta;
    m.order_no = val('order_no') || 'PRE-' + p.id;
    m.order_date = val('order_date');
    m.delivery_date = val('delivery_date');
    m.priority = val('priority');
    m.recipient = { company: val('company'), name: val('recipient_name'), contact: val('contact') };
    m.delivery_address = {
      street: val('street'),
      postal_code: val('postal'),
      city: val('city'),
      country: val('country'),
    };
    m.confirmation_note = val('confirmation_note');
    m.included_header_fields = readChecks('headerChecks');
    save();
    renderArchive();
    message('Zapisano nagłówek Pre-Orderu.');
  }
  function formItem(prefix = '') {
    let q = n(prefix + 'qty_net'),
      c = n(prefix + 'qty_carton'),
      p = n(prefix + 'qty_cartons_palette'),
      r = calc(q, c, p);
    return {
      product_name: val(prefix + 'product_name'),
      product_type: val(prefix + 'product_type') || '—',
      order_channel: val(prefix + 'order_channel') || '—',
      sku: val(prefix + 'sku'),
      series: val(prefix + 'series'),
      batch: val(prefix + 'batch'),
      qty_net: q,
      qty_display_pieces: n(prefix + 'qty_display_pieces'),
      qty_carton: c,
      order_cartons: r.cartons,
      qty_cartons_palette: p,
      qty_displays_palette: n(prefix + 'qty_displays_palette'),
      qty_pallets: r.pallets,
      pallet_breakdown: r.text,
      box_paper_color: val(prefix + 'box_paper_color') || '—',
      filter_color: val(prefix + 'filter_color') || '—',
      leaf_count: n(prefix + 'leaf_count'),
      dimensions: val(prefix + 'dimensions') || '—',
      other_criteria:
        [val(prefix + 'criteria'), val(prefix + 'item_notes')].filter(Boolean).join(' · ') || '—',
      included_fields: prefix ? readChecks('editChecks') : readChecks('itemChecks'),
    };
  }
  function addItem() {
    let item = formItem();
    if (!item.product_name || item.qty_net <= 0) {
      message('Podaj nazwę pozycji i ilość większą od zera.', 'warn');
      return;
    }
    current().items.push(item);
    save();
    clearItemForm();
    renderItems();
    renderArchive();
    message('Dodano pozycję. Możesz teraz dodać kolejną.');
  }
  function clearItemForm() {
    [
      'product_name',
      'product_type',
      'order_channel',
      'sku',
      'series',
      'batch',
      'box_paper_color',
      'filter_color',
      'dimensions',
      'criteria',
      'item_notes',
    ].forEach((x) => (document.getElementById(x).value = ''));
    [
      'qty_net',
      'qty_display_pieces',
      'qty_carton',
      'qty_cartons_palette',
      'qty_displays_palette',
      'leaf_count',
    ].forEach((x) => (document.getElementById(x).value = 0));
    updateCalc();
  }
  function renderItems() {
    let items = current().items;
    document.getElementById('itemsTitle').textContent = 'Pozycje Pre-Orderu (' + items.length + ')';
    document.getElementById('itemsEmpty').classList.toggle('hidden', !!items.length);
    let box = document.getElementById('itemsTable');
    box.classList.toggle('hidden', !items.length);
    if (!items.length) return;
    let cols = [
      'product_name',
      'product_type',
      'order_channel',
      'sku',
      'series',
      'batch',
      'leaf_count',
      'dimensions',
      'qty_net',
      'qty_display_pieces',
      'qty_carton',
      'order_cartons',
      'qty_cartons_palette',
      'qty_displays_palette',
      'pallet_breakdown',
      'box_paper_color',
    ];
    box.innerHTML =
      '<table><thead><tr>' +
      [
        'Nazwa',
        'Typ',
        'Klient',
        'SKU/EAN',
        'Seria',
        'Partia',
        'Listki',
        'Wymiary',
        'Ilość',
        'Display',
        'Karton',
        'Kartony zam.',
        'Kartony/pal.',
        'Displaye/pal.',
        'Palety',
        'Papier',
        'Akcje',
      ]
        .map((x) => '<th>' + x + '</th>')
        .join('') +
      '</tr></thead><tbody>' +
      items
        .map(
          (it, i) =>
            '<tr>' +
            cols
              .map((k) => '<td>' + esc(k === 'order_cartons' ? formatNo(it[k]) : it[k]) + '</td>')
              .join('') +
            '<td class="itemActions"><button data-eoclick="openEdit(' +
            i +
            ')">✏️</button><button data-eoclick="duplicateItem(' +
            i +
            ')">📑</button><button class="danger" data-eoclick="removeItem(' +
            i +
            ')">🗑</button></td></tr>',
        )
        .join('') +
      '</tbody></table>';
  }
  function duplicateItem(i) {
    let name = prompt('Nowa nazwa powielonej pozycji:', current().items[i].product_name);
    if (!name?.trim()) return;
    let x = structuredClone(current().items[i]);
    x.product_name = name.trim();
    current().items.push(x);
    save();
    renderItems();
    renderArchive();
    message('Powielono pozycję z nową nazwą.');
  }
  function removeItem(i) {
    if (confirm('Usunąć wybraną pozycję?')) {
      current().items.splice(i, 1);
      save();
      renderItems();
      renderArchive();
    }
  }
  function openEdit(i) {
    editIndex = i;
    let it = current().items[i];
    let fs = [
      ['product_name', 'Nazwa towaru / usługi', 'text'],
      ['product_type', 'Produkt / typ', 'text'],
      ['order_channel', 'Klient', 'text'],
      ['sku', 'SKU/EAN', 'text'],
      ['series', 'Seria', 'text'],
      ['batch', 'Partia', 'text'],
      ['qty_net', 'Ilość', 'number'],
      ['qty_display_pieces', 'Ilość w display', 'number'],
      ['qty_carton', 'Ilość w kartonie', 'number'],
      ['qty_cartons_palette', 'Kartony na palecie', 'number'],
      ['qty_displays_palette', 'Displaye na palecie', 'number'],
      ['box_paper_color', 'Kolor / nazwa papieru', 'text'],
      ['filter_color', 'Kolor filtrów', 'text'],
      ['leaf_count', 'Ilość listków', 'number'],
      ['dimensions', 'Wymiary filtrów', 'text'],
      ['criteria', 'Inne kryteria / uwagi', 'text'],
      ['item_notes', 'Dodatkowe uwagi', 'text'],
    ];
    document.getElementById('editFields').innerHTML =
      '<div class="grid">' +
      fs
        .map(
          ([k, l, t]) =>
            '<label>' +
            l +
            '<input id="e_' +
            k +
            '" type="' +
            t +
            '" min="0" value="' +
            esc(k === 'criteria' ? it.other_criteria : (it[k] ?? '')) +
            '"></label>',
        )
        .join('') +
      '</div>';
    checks('editChecks', it.included_fields, labels);
    editDialog.showModal();
  }
  function saveEditedItem() {
    let get = (k) => document.getElementById('e_' + k).value.trim(),
      num = (k) => Number(get(k)) || 0,
      q = num('qty_net'),
      c = num('qty_carton'),
      p = num('qty_cartons_palette'),
      r = calc(q, c, p);
    if (!get('product_name') || q <= 0) {
      message('Podaj nazwę pozycji i ilość większą od zera.', 'warn');
      return;
    }
    let it = current().items[editIndex];
    Object.assign(it, {
      product_name: get('product_name'),
      product_type: get('product_type') || '—',
      order_channel: get('order_channel') || '—',
      sku: get('sku'),
      series: get('series'),
      batch: get('batch'),
      qty_net: q,
      qty_display_pieces: num('qty_display_pieces'),
      qty_carton: c,
      order_cartons: r.cartons,
      qty_cartons_palette: p,
      qty_displays_palette: num('qty_displays_palette'),
      qty_pallets: r.pallets,
      pallet_breakdown: r.text,
      box_paper_color: get('box_paper_color') || '—',
      filter_color: get('filter_color') || '—',
      leaf_count: num('leaf_count'),
      dimensions: get('dimensions') || '—',
      other_criteria: [get('criteria'), get('item_notes')].filter(Boolean).join(' · ') || '—',
      included_fields: readChecks('editChecks'),
    });
    save();
    editDialog.close();
    renderItems();
    renderArchive();
    message('Zapisano zmiany pozycji.');
  }
  function newPreorder() {
    if (!confirm('Utworzyć nowy, pusty Pre-Order?')) return;
    let p = blank();
    state.preorders.push(p);
    state.currentId = p.id;
    save();
    setup();
    message('Utworzono kolejny Pre-Order.');
  }
  function clonePreorder() {
    let source = current(),
      copy = structuredClone(source),
      suggested = 'REPRINT-' + (source.meta?.order_no || source.id),
      orderNo = prompt('Numer dla klonu / reprintu:', suggested);
    if (orderNo === null) return;
    copy.id = uid();
    copy.created_at = new Date().toISOString();
    copy.meta = copy.meta || {};
    copy.meta.order_no = orderNo.trim() || suggested;
    copy.meta.confirmation_note = [
      copy.meta.confirmation_note,
      'Kopia / reprint dokumentu: ' + (source.meta?.order_no || source.id),
    ]
      .filter(Boolean)
      .join(' · ');
    state.preorders.push(copy);
    state.currentId = copy.id;
    save();
    setup();
    message('Utworzono niezależny klon Pre-Orderu.');
  }
  function renderConsolidation() {
    let currentId = current().id;
    document.getElementById('consolidationList').innerHTML = state.preorders
      .map(
        (x) =>
          '<label class="archive"><span><input type="checkbox" class="consolidatePick" value="' +
          x.id +
          '"> <b>' +
          esc(x.meta?.order_no || 'Pre-Order roboczy') +
          '</b><br><small>pozycji: ' +
          x.items.length +
          ' · ' +
          esc(x.created_at?.replace('T', ' ').slice(0, 16) || '') +
          (x.id === currentId ? ' · bieżący' : '') +
          '</small></span></label>',
      )
      .join('');
  }
  function consolidatePreorders() {
    let ids = [...document.querySelectorAll('.consolidatePick:checked')].map((x) => x.value);
    if (ids.length < 2) {
      message('Zaznacz co najmniej dwa Pre-Ordery do konsolidacji.', 'warn');
      return;
    }
    let sources = state.preorders.filter((x) => ids.includes(x.id)),
      first = sources[0],
      copy = blank(),
      suggested =
        'KONS-' +
        new Date().toISOString().slice(0, 10).replaceAll('-', '') +
        '-' +
        uid().toUpperCase(),
      orderNo = prompt('Numer zbiorczego Pre-Orderu:', suggested);
    if (orderNo === null) return;
    copy.meta = structuredClone(first.meta || {});
    copy.meta.order_no = orderNo.trim() || suggested;
    copy.meta.order_date = iso();
    copy.meta.confirmation_note = [
      copy.meta.confirmation_note,
      'Konsolidacja dokumentów: ' + sources.map((x) => x.meta?.order_no || x.id).join(', '),
    ]
      .filter(Boolean)
      .join(' · ');
    copy.items = sources.flatMap((x) => structuredClone(x.items || []));
    state.preorders.push(copy);
    state.currentId = copy.id;
    save();
    setup();
    message(
      'Utworzono zbiorczy Pre-Order z ' +
        sources.length +
        ' dokumentów i ' +
        copy.items.length +
        ' pozycjami.',
    );
  }
  function renderArchiveCount() {
    document.getElementById('archiveCount').textContent = 'Archiwum: ' + state.preorders.length;
  }
  function renderArchive() {
    let p = current();
    document.getElementById('archiveList').innerHTML = [...state.preorders]
      .reverse()
      .map(
        (x) =>
          '<div class="archive"><div><b>' +
          esc(x.meta?.order_no || 'Pre-Order roboczy') +
          '</b><br><small>pozycji: ' +
          x.items.length +
          ' · ' +
          esc(x.created_at?.replace('T', ' ').slice(0, 16) || '') +
          '</small></div><button class="secondary" data-eoclick="openArchive(\'' +
          x.id +
          '\')" ' +
          (x.id === p.id ? 'disabled' : '') +
          '>Otwórz</button></div>',
      )
      .join('');
    renderConsolidation();
  }
  function openArchive(id) {
    state.currentId = id;
    save();
    setup();
    message('Otworzono wybrany Pre-Order.');
  }
  function exportArchive() {
    download(
      new Blob(
        [
          JSON.stringify(
            {
              format: 'system-zarzadzania-produkcja/preorder-archive',
              version: 1,
              exported_at: new Date().toISOString(),
              preorders: state.preorders,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
      'archiwum_preorderow_' + new Date().toISOString().slice(0, 10) + '.json',
    );
  }
  function importArchive(file) {
    if (!file) return;
    let reader = new FileReader();
    reader.onload = () => {
      try {
        let d = JSON.parse(reader.result);
        if (!Array.isArray(d.preorders)) throw Error();
        let added = 0,
          duplicates = 0,
          ids = new Set(state.preorders.map((x) => x.id)),
          prints = new Set(state.preorders.map((x) => JSON.stringify(x)));
        d.preorders.forEach((x) => {
          if (!x || !Array.isArray(x.items)) {
            return;
          }
          if (prints.has(JSON.stringify(x))) {
            duplicates++;
            return;
          }
          x = structuredClone(x);
          if (ids.has(x.id)) x.id = uid();
          x.meta = x.meta || {};
          x.items = x.items || [];
          state.preorders.push(x);
          ids.add(x.id);
          added++;
        });
        save();
        renderArchive();
        message('Zaimportowano: ' + added + ' · duplikaty pominięte: ' + duplicates);
      } catch (e) {
        message('Plik nie jest poprawnym archiwum Pre-Orderów JSON.', 'warn');
      }
    };
    reader.readAsText(file);
    document.getElementById('importFile').value = '';
  }
  function ascii(v) {
    const m = {
      ą: 'a',
      ć: 'c',
      ę: 'e',
      ł: 'l',
      ń: 'n',
      ó: 'o',
      ś: 's',
      ź: 'z',
      ż: 'z',
      Ą: 'A',
      Ć: 'C',
      Ę: 'E',
      Ł: 'L',
      Ń: 'N',
      Ó: 'O',
      Ś: 'S',
      Ź: 'Z',
      Ż: 'Z',
    };
    return String(v ?? '')
      .replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, (c) => m[c])
      .replace(/[\\()]/g, (c) => '\\' + c);
  }
  function pdfText(text, x, y, size = 8, bold = false) {
    return (
      'BT /F' +
      (bold ? 2 : 1) +
      ' ' +
      size +
      ' Tf ' +
      x +
      ' ' +
      y +
      ' Td (' +
      ascii(text) +
      ') Tj ET'
    );
  }
  function wrap(v, n = 43) {
    let a = [],
      w = '';
    ascii(v)
      .split(/\s+/)
      .forEach((z) => {
        if ((w + ' ' + z).trim().length > n) {
          a.push(w);
          w = z;
        } else w = (w + ' ' + z).trim();
      });
    if (w) a.push(w);
    return a.length ? a : ['-'];
  }
  function pdfDocument(lang) {
    let p = current(),
      m = p.meta || {},
      isEn = lang === 'en',
      L = isEn
        ? {
            title: 'E-Order - Electronic Order Confirmation',
            no: 'Pre-Order No.',
            date: 'Order date',
            delivery: 'Planned delivery date',
            recipient: 'Recipient',
            address: 'Delivery address',
            item: 'ITEM',
            notes: 'Notes',
            summary: 'PALLET SUMMARY',
          }
        : {
            title: 'E-Order - Elektroniczne Potwierdzenie Zamowienia',
            no: 'Numer Pre-Orderu',
            date: 'Data zamowienia',
            delivery: 'Planowana data dostawy',
            recipient: 'Odbiorca',
            address: 'Adres dostawy',
            item: 'POZYCJA',
            notes: 'Uwagi',
            summary: 'PODSUMOWANIE PALET',
          };
    let pages = [],
      head = m.included_header_fields || {},
      rec = m.recipient || {},
      adr = m.delivery_address || {},
      header = [];
    if (head.order_no !== false) header.push([L.no, m.order_no]);
    if (head.order_date !== false) header.push([L.date, m.order_date]);
    if (head.delivery_date !== false) header.push([L.delivery, m.delivery_date]);
    if (head.recipient !== false)
      header.push([L.recipient, [rec.company, rec.name, rec.contact].filter(Boolean).join(' · ')]);
    if (head.delivery_address !== false)
      header.push([
        L.address,
        [adr.street, [adr.postal_code, adr.city].filter(Boolean).join(' '), adr.country]
          .filter(Boolean)
          .join(', '),
      ]);
    let base = [
      '0.09 0.23 0.48 rg 0 770 595 72 re f',
      '1 1 1 rg',
      pdfText(L.title, 42, 810, 16, true),
      '0.94 0.96 0.99 rg 35 728 525 26 re f',
      '0.09 0.23 0.48 rg',
    ];
    let y = 743;
    header.forEach(([a, b], i) => {
      let x = i % 2 ? 305 : 45,
        yy = y - Math.floor(i / 2) * 29;
      base.push(pdfText(a, x, yy, 7, true), pdfText(b || '-', x + 82, yy, 7));
    });
    y = header.length ? y - Math.ceil(header.length / 2) * 29 - 9 : 720;
    let page = base.slice(),
      pageY = y;
    function newPage() {
      pages.push(page.join('\n'));
      page = base.slice();
      pageY = y;
    }
    p.items.forEach((it, idx) => {
      let inc = it.included_fields || {},
        fields = allFields
          .filter((k) => inc[k] !== false)
          .map((k) => [
            isEn
              ? {
                  order_channel: 'Customer',
                  product_type: 'Product / type',
                  filter_color: 'Filter color',
                  leaf_count: 'Leaf count',
                  dimensions: 'Filter dimensions',
                  box_paper_color: 'Paper color / name',
                  other_criteria: 'Other criteria',
                  qty_net: 'Quantity',
                  qty_display_pieces: 'Qty in display',
                  qty_carton: 'Qty in carton',
                  order_cartons: 'Order cartons',
                  qty_cartons_palette: 'Cartons on pallet',
                  qty_displays_palette: 'Displays on pallet',
                  pallet_breakdown: 'Pallet breakdown',
                }[k] || labels[k]
              : labels[k],
            k === 'order_cartons' ? formatNo(it[k]) : it[k],
          ]);
      let lines =
        fields.reduce((s, [a, b]) => s + Math.max(wrap(a, 22).length, wrap(b, 38).length), 0) +
        1 +
        (head.confirmation_note !== false && m.confirmation_note ? 2 : 0);
      let height = 28 + lines * 13;
      if (pageY - height < 56) newPage();
      page.push(
        '0.09 0.23 0.48 rg 35 ' + (pageY - 22) + ' 525 22 re f',
        '1 1 1 rg',
        pdfText(L.item + ' ' + (idx + 1) + ': ' + it.product_name, 43, pageY - 15, 9, true),
        '0.09 0.23 0.48 rg',
      );
      pageY -= 33;
      fields.forEach(([a, b]) => {
        let aw = wrap(a, 22),
          bw = wrap(b ?? '-', 38),
          rows = Math.max(aw.length, bw.length);
        for (let q = 0; q < rows; q++) {
          page.push(pdfText(aw[q] || '', 45, pageY, 7, true), pdfText(bw[q] || '', 190, pageY, 7));
          pageY -= 13;
        }
      });
      if (head.confirmation_note !== false && m.confirmation_note) {
        page.push(
          pdfText(L.notes, 45, pageY, 7, true),
          pdfText(m.confirmation_note, 190, pageY, 7),
        );
        pageY -= 14;
      }
      page.push('0.80 0.85 0.92 RG 0.5 w 35 ' + (pageY + 4) + ' m 560 ' + (pageY + 4) + ' l S');
      pageY -= 11;
    });
    let groups = {};
    p.items.forEach((it) => {
      let cap = Number(it.qty_cartons_palette) || 0;
      if (cap) groups[cap] = (groups[cap] || 0) + (Number(it.order_cartons) || 0);
    });
    if (Object.keys(groups).length) {
      if (pageY - 75 < 56) newPage();
      page.push(pdfText(L.summary, 35, pageY, 13, true));
      pageY -= 20;
      page.push(
        '0.09 0.23 0.48 rg 35 ' + (pageY - 14) + ' 525 18 re f',
        '1 1 1 rg',
        pdfText(isEn ? 'Cartons / pallet' : 'Kartony / paleta', 42, pageY - 8, 7, true),
        pdfText(isEn ? 'Total cartons' : 'Kartony lacznie', 150, pageY - 8, 7, true),
        pdfText(isEn ? 'Full pallets' : 'Pelne palety', 270, pageY - 8, 7, true),
        pdfText(isEn ? 'Remaining cartons' : 'Pozostale kartony', 370, pageY - 8, 7, true),
        pdfText(isEn ? 'Pallets to dispatch' : 'Palety do wysylki', 475, pageY - 8, 7, true),
        '0.09 0.23 0.48 rg',
      );
      pageY -= 28;
      Object.entries(groups).forEach(([cap, cart]) => {
        let full = Math.floor(cart / cap),
          rest = cart - full * cap;
        page.push(
          pdfText(cap, 42, pageY, 8),
          pdfText(formatNo(cart), 150, pageY, 8),
          pdfText(full, 280, pageY, 8),
          pdfText(formatNo(rest), 390, pageY, 8),
          pdfText(full + (rest > 0 ? 1 : 0), 510, pageY, 8),
        );
        pageY -= 15;
      });
    }
    pages.push(page.join('\n'));
    return rawPdf(pages);
  }
  function rawPdf(pages) {
    let objs = [
      '',
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [' +
        pages.map((_, i) => 6 + i * 2 + ' 0 R').join(' ') +
        '] /Count ' +
        pages.length +
        ' >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    ];
    pages.forEach((s, i) => {
      let page = 6 + i * 2,
        content = page + 1;
      objs[page] =
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' +
        content +
        ' 0 R >>';
      objs[content] = '<< /Length ' + s.length + ' >>\nstream\n' + s + '\nendstream';
    });
    let out = '%PDF-1.4\n',
      offs = [0];
    for (let i = 1; i < objs.length; i++) {
      offs[i] = out.length;
      out += i + ' 0 obj\n' + objs[i] + '\nendobj\n';
    }
    let start = out.length;
    out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
    for (let i = 1; i < objs.length; i++) out += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    return (
      out + 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF'
    );
  }
  function pdfDocument(lang) {
    let p = current(),
      m = p.meta || {},
      en = lang === 'en',
      L = en
        ? {
            title: 'E-Order - Electronic Order Confirmation',
            no: 'Pre-Order No.',
            date: 'Order date',
            delivery: 'Planned delivery date',
            recipient: 'Recipient',
            address: 'Delivery address',
            item: 'ITEM',
            customer: 'Customer',
            type: 'Product / type',
            series: 'Series',
            batch: 'Batch / LOT',
            filter: 'Filter color',
            leaf: 'Leaf count',
            dimensions: 'Filter dimensions',
            paper: 'Paper color / name',
            criteria: 'Other criteria',
            quantity: 'Quantity',
            display: 'Qty in display',
            carton: 'Qty in carton',
            orderCartons: 'Order cartons',
            cartonsPal: 'Cartons on pallet',
            displaysPal: 'Displays on pallet',
            breakdown: 'Pallet breakdown',
            summary: 'PALLET SUMMARY',
            total: 'Total cartons',
            full: 'Full pallets',
            remaining: 'Remaining cartons',
            dispatch: 'Pallets to dispatch',
          }
        : {
            title: 'E-Order - Elektroniczne Potwierdzenie Zamowienia',
            no: 'Numer Pre-Orderu',
            date: 'Data zamowienia',
            delivery: 'Planowana data dostawy',
            recipient: 'Odbiorca',
            address: 'Adres dostawy',
            item: 'POZYCJA',
            customer: 'Klient',
            type: 'Produkt / typ',
            series: 'Seria',
            batch: 'Partia / LOT',
            filter: 'Kolor filtrow',
            leaf: 'Ilosc listkow',
            dimensions: 'Wymiary filtrow',
            paper: 'Kolor / nazwa papieru',
            criteria: 'Inne kryteria',
            quantity: 'Ilosc',
            display: 'Ilosc w display',
            carton: 'Ilosc w kartonie',
            orderCartons: 'Kartony z zamowienia',
            cartonsPal: 'Kartony na palecie',
            displaysPal: 'Displaye na palecie',
            breakdown: 'Rozbicie paletowe',
            summary: 'PODSUMOWANIE PALET',
            total: 'Kartony lacznie',
            full: 'Pelne palety',
            remaining: 'Pozostale kartony',
            dispatch: 'Palety do wysylki',
          };
    let navy = '0.09 0.23 0.48',
      pale = '0.93 0.96 1',
      grid = '0.74 0.79 0.87';
    let rec = m.recipient || {},
      adr = m.delivery_address || {},
      head = m.included_header_fields || {};
    function text(v, x, y, size = 8, bold = false) {
      return pdfText(v, x, y, size, bold);
    }
    function rect(x, y, w, h, color) {
      return color + ' rg ' + x + ' ' + y + ' ' + w + ' ' + h + ' re f';
    }
    function line(x1, y1, x2, y2) {
      return grid + ' RG 0.45 w ' + x1 + ' ' + y1 + ' m ' + x2 + ' ' + y2 + ' l S';
    }
    function pageHeader() {
      let a = [
          rect(35, 770, 525, 38, navy),
          '1 1 1 rg',
          text(L.title, 47, 786, 16, true),
          navy + ' rg',
          text('emburn', 482, 786, 14, true),
          '0 0 0 rg',
          text('tobacco', 510, 776, 6, true),
        ],
        rows = [];
      if (head.order_no !== false)
        rows.push([L.no, m.order_no || '-', L.date, m.order_date || '-']);
      if (head.delivery_date !== false || head.recipient !== false)
        rows.push([
          L.delivery,
          head.delivery_date !== false ? m.delivery_date || '-' : '',
          L.recipient,
          head.recipient !== false
            ? [rec.company, rec.name, rec.contact].filter(Boolean).join(' · ') || '-'
            : '',
        ]);
      if (head.delivery_address !== false)
        rows.push([
          L.address,
          [adr.street, [adr.postal_code, adr.city].filter(Boolean).join(' '), adr.country]
            .filter(Boolean)
            .join(', ') || '-',
          '',
          '',
        ]);
      let y = 740;
      rows.forEach((r) => {
        let xs = [35, 150, 310, 420, 560];
        a.push(rect(35, y - 25, 115, 25, pale), rect(310, y - 25, 110, 25, pale));
        for (let i = 0; i < 4; i++) a.push(line(xs[i], y - 25, xs[i], y));
        a.push(
          line(560, y - 25, 560, y),
          line(35, y - 25, 560, y),
          line(35, y, 560, y),
          '0.09 0.23 0.48 rg',
          text(r[0], 42, y - 15, 7.5, true),
          text(r[1], 157, y - 15, 8),
          text(r[2], 317, y - 15, 7.5, true),
          text(r[3], 427, y - 15, 8),
        );
        y -= 25;
      });
      return { a, y: y - 20 };
    }
    function addPairRow(a, y, leftLabel, leftValue, rightLabel, rightValue) {
      let xs = [35, 150, 310, 420, 560];
      a.push(
        rect(35, y - 27, 115, 27, '0.96 0.97 0.99'),
        rect(310, y - 27, 110, 27, '0.96 0.97 0.99'),
      );
      for (let i = 0; i < 4; i++) a.push(line(xs[i], y - 27, xs[i], y));
      a.push(
        line(560, y - 27, 560, y),
        line(35, y - 27, 560, y),
        line(35, y, 560, y),
        '0.09 0.23 0.48 rg',
        text(leftLabel, 42, y - 17, 8, true),
        text(leftValue ?? '—', 157, y - 17, 8),
        text(rightLabel, 317, y - 17, 8, true),
        text(rightValue ?? '—', 427, y - 17, 8),
      );
      return y - 27;
    }
    function itemPage(it, index) {
      let q = pageHeader(),
        a = q.a,
        y = q.y,
        inc = it.included_fields || {},
        shown = (k) => (inc[k] === false ? '—' : (it[k] ?? '—')),
        pairs = [
          [L.customer, shown('order_channel'), L.type, shown('product_type')],
          ['SKU / EAN', shown('sku'), L.series, shown('series')],
          [L.batch, shown('batch'), L.filter, shown('filter_color')],
          [L.leaf, shown('leaf_count'), L.dimensions, shown('dimensions')],
          [L.paper, shown('box_paper_color'), L.criteria, shown('other_criteria')],
          [L.quantity, shown('qty_net'), L.display, shown('qty_display_pieces')],
          [L.carton, shown('qty_carton'), L.orderCartons, shown('order_cartons')],
          [
            L.cartonsPal,
            shown('qty_cartons_palette'),
            L.displaysPal,
            shown('qty_displays_palette'),
          ],
        ];
      a.push(
        rect(35, y - 25, 525, 25, navy),
        '1 1 1 rg',
        text(L.item + ' ' + index + ': ' + it.product_name, 42, y - 16, 10, true),
      );
      y -= 25;
      pairs.forEach((r) => (y = addPairRow(a, y, ...r)));
      a.push(
        rect(35, y - 27, 115, 27, '0.96 0.97 0.99'),
        line(35, y - 27, 35, y),
        line(150, y - 27, 150, y),
        line(560, y - 27, 560, y),
        line(35, y - 27, 560, y),
        line(35, y, 560, y),
        '0.09 0.23 0.48 rg',
        text(L.breakdown, 42, y - 17, 8, true),
        text(shown('pallet_breakdown'), 157, y - 17, 8),
      );
      y -= 27;
      if (head.confirmation_note !== false && m.confirmation_note) {
        a.push(
          rect(35, y - 27, 115, 27, '0.96 0.97 0.99'),
          line(35, y - 27, 35, y),
          line(150, y - 27, 150, y),
          line(560, y - 27, 560, y),
          line(35, y - 27, 560, y),
          line(35, y, 560, y),
          '0.09 0.23 0.48 rg',
          text(en ? 'Notes' : 'Uwagi', 42, y - 17, 8, true),
          text(m.confirmation_note, 157, y - 17, 7),
        );
        y -= 27;
      }
      return a.join('\n');
    }
    function summaryPage(groups) {
      let q = pageHeader(),
        a = q.a,
        y = q.y - 22;
      a.push(navy + ' rg', text(L.summary, 35, y, 18, true));
      y -= 26;
      let xs = [35, 140, 245, 350, 455, 560],
        heads = [
          en ? 'Cartons / pallet' : 'Kartony / paleta',
          L.total,
          L.full,
          L.remaining,
          L.dispatch,
        ];
      a.push(rect(35, y - 34, 525, 34, navy), '1 1 1 rg');
      heads.forEach((h, i) => a.push(text(h, xs[i] + 7, y - 20, 7.5, true)));
      y -= 34;
      Object.entries(groups).forEach(([cap, cart]) => {
        let full = Math.floor(cart / cap),
          rest = cart - full * cap,
          vals = [cap, formatNo(cart), full, formatNo(rest), full + (rest > 0 ? 1 : 0)];
        for (let i = 0; i < 5; i++) {
          a.push(line(xs[i], y - 24, xs[i], y));
          if (i === 0) a.push(line(xs[i], y - 24, xs[5], y - 24));
          a.push('0.09 0.23 0.48 rg', text(vals[i], xs[i] + 10, y - 15, 8));
        }
        a.push(line(xs[5], y - 24, xs[5], y));
        y -= 24;
      });
      return a.join('\n');
    }
    let pages = p.items.map((it, i) => itemPage(it, i + 1)),
      groups = {};
    p.items.forEach((it) => {
      let cap = Number(it.qty_cartons_palette) || 0;
      if (cap) groups[cap] = (groups[cap] || 0) + (Number(it.order_cartons) || 0);
    });
    if (Object.keys(groups).length) pages.push(summaryPage(groups));
    return rawPdf(pages);
  }
  function pdfDocument(lang) {
    let p = current(),
      m = p.meta || {},
      en = lang === 'en',
      N = '0.09 0.23 0.48',
      P = '0.93 0.96 1',
      G = '0.74 0.79 0.87',
      T = en
        ? [
            'E-Order - Electronic Order Confirmation',
            'Pre-Order No.',
            'Order date',
            'Planned delivery date',
            'Recipient',
            'Delivery address',
            'ITEM',
            'Customer',
            'Product / type',
            'Series',
            'Batch / LOT',
            'Filter color',
            'Leaf count',
            'Filter dimensions',
            'Paper color / name',
            'Other criteria',
            'Quantity',
            'Qty in display',
            'Qty in carton',
            'Order cartons',
            'Cartons on pallet',
            'Displays on pallet',
            'Pallet breakdown',
            'PALLET SUMMARY',
            'Cartons / pallet',
            'Total cartons',
            'Full pallets',
            'Remaining cartons',
            'Pallets to dispatch',
            'Notes',
          ]
        : [
            'E-Order - Elektroniczne Potwierdzenie Zamowienia',
            'Numer Pre-Orderu',
            'Data zamowienia',
            'Planowana data dostawy',
            'Odbiorca',
            'Adres dostawy',
            'POZYCJA',
            'Klient',
            'Produkt / typ',
            'Seria',
            'Partia / LOT',
            'Kolor filtrow',
            'Ilosc listkow',
            'Wymiary filtrow',
            'Kolor / nazwa papieru',
            'Inne kryteria',
            'Ilosc',
            'Ilosc w display',
            'Ilosc w kartonie',
            'Kartony z zamowienia',
            'Kartony na palecie',
            'Displaye na palecie',
            'Rozbicie paletowe',
            'PODSUMOWANIE PALET',
            'Kartony / paleta',
            'Kartony lacznie',
            'Pelne palety',
            'Pozostale kartony',
            'Palety do wysylki',
            'Uwagi',
          ],
      r = m.recipient || {},
      d = m.delivery_address || {},
      h = m.included_header_fields || {};
    let txt = (v, x, y, s = 8, b = false) => pdfText(v, x, y, s, b),
      cell = (a, x, y, w, hh, bg) =>
        a.push(
          bg + ' rg ' + x + ' ' + y + ' ' + w + ' ' + hh + ' re f',
          G + ' RG 0.45 w ' + x + ' ' + y + ' ' + w + ' ' + hh + ' re S',
        );
    function pageHeader() {
      let a = [
          N + ' rg 35 770 525 38 re f',
          '1 1 1 rg',
          txt(T[0], 47, 786, 16, true),
          N + ' rg',
          txt('emburn', 482, 786, 14, true),
          '0 0 0 rg',
          txt('tobacco', 510, 776, 6, true),
        ],
        rows = [];
      if (h.order_no !== false) rows.push([T[1], m.order_no || '-', T[2], m.order_date || '-']);
      if (h.delivery_date !== false || h.recipient !== false)
        rows.push([
          T[3],
          h.delivery_date !== false ? m.delivery_date || '-' : '',
          T[4],
          h.recipient !== false
            ? [r.company, r.name, r.contact].filter(Boolean).join(' · ') || '-'
            : '',
        ]);
      if (h.delivery_address !== false)
        rows.push([
          T[5],
          [d.street, [d.postal_code, d.city].filter(Boolean).join(' '), d.country]
            .filter(Boolean)
            .join(', ') || '-',
          '',
          '',
        ]);
      let y = 725;
      rows.forEach((z) => {
        cell(a, 35, y, 115, 28, P);
        cell(a, 150, y, 160, 28, '1 1 1');
        cell(a, 310, y, 110, 28, P);
        cell(a, 420, y, 140, 28, '1 1 1');
        a.push(
          N + ' rg',
          txt(z[0], 42, y + 10, 7.5, true),
          txt(z[2], 317, y + 10, 7.5, true),
          '0.08 0.13 0.21 rg',
          txt(z[1], 157, y + 10, 8),
          txt(z[3], 427, y + 10, 8),
        );
        y -= 28;
      });
      return [a, y - 18];
    }
    function itemPage(it, i) {
      let [a, y] = pageHeader(),
        inc = it.included_fields || {},
        show = (k) => (inc[k] === false ? '-' : (it[k] ?? '-')),
        rows = [
          [T[7], show('order_channel'), T[8], show('product_type')],
          ['SKU / EAN', show('sku'), T[9], show('series')],
          [T[10], show('batch'), T[11], show('filter_color')],
          [T[12], show('leaf_count'), T[13], show('dimensions')],
          [T[14], show('box_paper_color'), T[15], show('other_criteria')],
          [T[16], show('qty_net'), T[17], show('qty_display_pieces')],
          [T[18], show('qty_carton'), T[19], show('order_cartons')],
          [T[20], show('qty_cartons_palette'), T[21], show('qty_displays_palette')],
        ];
      a.push(
        N + ' rg 35 ' + (y - 25) + ' 525 25 re f',
        '1 1 1 rg',
        txt(T[6] + ' ' + i + ': ' + it.product_name, 42, y - 16, 10, true),
      );
      y -= 25;
      rows.forEach((z) => {
        cell(a, 35, y - 28, 115, 28, '0.96 0.97 0.99');
        cell(a, 150, y - 28, 160, 28, '1 1 1');
        cell(a, 310, y - 28, 110, 28, '0.96 0.97 0.99');
        cell(a, 420, y - 28, 140, 28, '1 1 1');
        a.push(
          N + ' rg',
          txt(z[0], 42, y - 18, 8, true),
          txt(z[2], 317, y - 18, 8, true),
          '0.08 0.13 0.21 rg',
          txt(z[1], 157, y - 18, 8),
          txt(z[3], 427, y - 18, 8),
        );
        y -= 28;
      });
      cell(a, 35, y - 28, 115, 28, '0.96 0.97 0.99');
      cell(a, 150, y - 28, 410, 28, '1 1 1');
      a.push(
        N + ' rg',
        txt(T[22], 42, y - 18, 8, true),
        '0.08 0.13 0.21 rg',
        txt(show('pallet_breakdown'), 157, y - 18, 8),
      );
      y -= 28;
      if (h.confirmation_note !== false && m.confirmation_note) {
        cell(a, 35, y - 28, 115, 28, '0.96 0.97 0.99');
        cell(a, 150, y - 28, 410, 28, '1 1 1');
        a.push(
          N + ' rg',
          txt(T[29], 42, y - 18, 8, true),
          '0.08 0.13 0.21 rg',
          txt(m.confirmation_note, 157, y - 18, 7),
        );
      }
      return a.join('\n');
    }
    function summary(groups) {
      let [a, y] = pageHeader();
      a.push(N + ' rg', txt(T[23], 35, y - 5, 18, true));
      y -= 38;
      let xs = [35, 140, 245, 350, 455],
        heads = [T[24], T[25], T[26], T[27], T[28]];
      heads.forEach((v, i) => {
        cell(a, xs[i], y - 34, 105, 34, N);
        a.push('1 1 1 rg', txt(v, xs[i] + 7, y - 20, 7.5, true));
      });
      y -= 34;
      Object.entries(groups).forEach(([cap, cart]) => {
        let full = Math.floor(cart / cap),
          rest = cart - full * cap,
          vals = [cap, formatNo(cart), full, formatNo(rest), full + (rest > 0 ? 1 : 0)];
        vals.forEach((v, i) => {
          cell(a, xs[i], y - 26, 105, 26, '1 1 1');
          a.push('0.08 0.13 0.21 rg', txt(v, xs[i] + 10, y - 16, 8));
        });
        y -= 26;
      });
      return a.join('\n');
    }
    let pages = p.items.map((it, i) => itemPage(it, i + 1)),
      groups = {};
    p.items.forEach((it) => {
      let cap = Number(it.qty_cartons_palette) || 0;
      if (cap) groups[cap] = (groups[cap] || 0) + (Number(it.order_cartons) || 0);
    });
    pages.push(summary(groups));
    return rawPdf(pages);
  }
  function downloadPdf(lang) {
    if (!current().items.length) {
      message('Dodaj przynajmniej jedną pozycję.', 'warn');
      return;
    }
    let name = (current().meta.order_no || current().id).replace(/[^a-z0-9_-]/gi, '_');
    download(
      new Blob([pdfDocument(lang)], { type: 'application/pdf' }),
      'preorder_' + lang.toUpperCase() + '_' + name + '.pdf',
    );
  }
  function download(blob, name) {
    let a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    downloadToolAnchor(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  setup();
  if (loadFailed)
    message(
      'Nie udało się odczytać wcześniejszych danych E-Order. Utworzono pusty formularz.',
      'warn',
    );

  const handlers = {
    saveHeader,
    newPreorder,
    updateCalc,
    addItem,
    clearItemForm,
    downloadPdf,
    clonePreorder,
    consolidatePreorders,
    exportArchive,
    importArchive,
    saveEditedItem,
    openEdit,
    duplicateItem,
    removeItem,
    openArchive,
  };
  for (const type of ['click', 'change', 'input'])
    host.addEventListener(type, (event) => {
      const el = event.target.closest?.('[data-eo' + type + ']');
      if (!el) return;
      const expr = el.getAttribute('data-eo' + type),
        m = /^(\w+)(?:\.(close))?\((.*)\)$/.exec(expr || '');
      if (!m) return;
      if (m[1] === 'editDialog' && m[2] === 'close') {
        document.getElementById('editDialog')?.close();
        return;
      }
      const fn = handlers[m[1]];
      if (!fn) return;
      const raw = m[3].trim();
      let args = [];
      if (raw === 'this.files[0]') args = [el.files[0]];
      else if (raw) {
        if (/^\d+$/.test(raw)) args = [Number(raw)];
        else if (/^'[^']*'$/.test(raw)) args = [raw.slice(1, -1)];
        else return;
      }
      fn(...args);
    });
}
