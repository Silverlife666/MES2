const required = [
  ['id', ['idtowaru', 'towarid', 'id']],
  ['symbol', ['symbol', 'towarsymbol']],
  ['name', ['nazwa', 'towarnazwa', 'name']],
  ['unit', ['jednostka', 'jednostkamiary', 'unit']],
  ['warehouseSymbol', ['symbolmagazynu', 'magazynsymbol', 'warehousesymbol']],
  ['warehouseName', ['nazwamagazynu', 'magazynnazwa', 'warehousename']],
  ['physical', ['stanfizyczny', 'stan', 'physicalstock']],
  ['reserved', ['rezerwacje', 'stanrez', 'reserved']],
  ['available', ['dostepnedoprodukcji', 'dostepne', 'available']],
];

const normalizeHeader = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

function parseCsv(text) {
  const source = text.replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] || '';
  const candidates = [';', ',', '\t'];
  const delimiter = candidates
    .map((value) => ({ value, count: [...firstLine].filter((char) => char === value).length }))
    .sort((a, b) => b.count - a.count)[0].value;
  const rows = [];
  let row = [],
    cell = '',
    quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"' && quoted && source[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (char === '"') quoted = !quoted;
    else if (!quoted && char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((value) => String(value).trim())) rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  row.push(cell);
  if (row.some((value) => String(value).trim())) rows.push(row);
  if (quoted) throw new Error('Plik CSV ma niedomknięty cudzysłów.');
  if (rows.length < 2) throw new Error('Plik CSV nie zawiera wierszy danych.');
  const headers = rows[0].map((value) => normalizeHeader(value));
  return rows
    .slice(1)
    .map((values) => Object.fromEntries(headers.map((key, index) => [key, values[index] ?? ''])));
}

function parseNumber(value, label) {
  let raw = String(value ?? '')
    .trim()
    .replace(/[\s\u00a0]/g, '');
  if (raw.includes(',') && raw.includes('.')) raw = raw.replace(/\./g, '').replace(',', '.');
  else raw = raw.replace(',', '.');
  const result = Number(raw);
  if (raw === '' || !Number.isFinite(result)) throw new Error(`Nieprawidłowa wartość: ${label}.`);
  return result;
}

function normalizeRows(input) {
  const source = Array.isArray(input)
    ? input
    : input && typeof input === 'object'
      ? input.inventory || input.items || input.data || input.rows
      : null;
  if (!Array.isArray(source) || source.length === 0)
    throw new Error('W pliku nie znaleziono listy towarów.');
  const seen = new Set();
  return source.map((original, index) => {
    const values = Object.fromEntries(
      Object.entries(original || {}).map(([key, value]) => [normalizeHeader(key), value]),
    );
    const read = (name) => {
      const aliases = required.find(([key]) => key === name)[1];
      const key = aliases.find((candidate) => Object.hasOwn(values, candidate));
      return key ? values[key] : undefined;
    };
    const id = String(read('id') ?? '').trim();
    const symbol = String(read('symbol') ?? '').trim();
    const name = String(read('name') ?? '').trim();
    const unit = String(read('unit') ?? '').trim();
    const warehouseSymbol = String(read('warehouseSymbol') ?? '').trim();
    const warehouseName = String(read('warehouseName') ?? '').trim();
    if (!/^\d+$/.test(id) || Number(id) <= 0)
      throw new Error(`Wiersz ${index + 2}: nieprawidłowe IdTowaru.`);
    if (!symbol || !name || !unit || !warehouseSymbol || !warehouseName)
      throw new Error(`Wiersz ${index + 2}: brakuje symbolu, nazwy, jednostki lub magazynu.`);
    const physical = parseNumber(read('physical'), 'StanFizyczny');
    const reserved = parseNumber(read('reserved'), 'Rezerwacje');
    const availableValue = read('available');
    const available =
      availableValue === undefined || String(availableValue).trim() === ''
        ? physical - reserved
        : parseNumber(availableValue, 'DostepneDoProdukcji');
    const key = `${id}|${warehouseSymbol.toLocaleLowerCase('pl')}`;
    if (seen.has(key)) throw new Error(`Wiersz ${index + 2}: powtórzony towar i magazyn.`);
    seen.add(key);
    return {
      id,
      symbol,
      name,
      unit,
      warehouseSymbol,
      warehouseName,
      physical,
      reserved,
      available,
    };
  });
}

export function mountInventory(root) {
  root.innerHTML = `<section class="panel inventory-page">
    <div class="online-section-head inventory-heading"><div><span class="online-kicker">WSPÓLNE DANE · LOGISTYKA</span><h1>Magazyn</h1><p>Centralne stany towarów dla modułów MES</p></div><span class="inventory-badge">W budowie</span></div>
    <div class="inventory-notice"><strong>Magazyn MES</strong><span>Docelowo będzie przechowywać wspólne stany i rezerwacje, importowane z pliku Subiekta. Pozostałe moduły będą korzystać z tych samych danych.</span></div>
    <div class="inventory-stages"><article><span class="inventory-stage-state ready">Podgląd pliku</span><h2>Wczytanie i kontrola</h2><p>Możesz sprawdzić plik JSON lub CSV. Podgląd pozostaje lokalnie w tej karcie.</p></article><article><span class="inventory-stage-state">W budowie</span><h2>Zapis wspólnego stanu</h2><p>Import do bazy MES i historia synchronizacji wymagają przygotowania backendu magazynowego.</p></article><article><span class="inventory-stage-state">W budowie</span><h2>Połączenie z modułami</h2><p>Podłączenie Bobiny i pozostałych modułów nastąpi po uruchomieniu wspólnego zapisu.</p></article></div>
    <section class="inventory-import panel"><div class="inventory-section-heading"><div><span class="online-kicker">IMPORT Z SUBIEKTA</span><h2>Sprawdź plik stanów</h2><p>Oczekiwane pola: IdTowaru, Symbol, Nazwa, Jednostka, SymbolMagazynu, NazwaMagazynu, StanFizyczny, Rezerwacje i DostepneDoProdukcji.</p></div><button class="button primary" type="button" data-inventory-pick>Wybierz plik</button></div><input data-inventory-file type="file" accept=".json,.csv,.txt,application/json,text/csv,text/plain" hidden><p class="inventory-import-help">Obsługiwane teraz: JSON oraz CSV (separator przecinek, średnik lub tabulator). Pliki XLSX i zapis do bazy MES są oznaczone jako „W budowie”.</p><p class="inventory-status" data-inventory-status role="status">Plik nie został wczytany.</p><div data-inventory-preview><div class="inventory-empty">Po wybraniu pliku pokażę kontrolę danych i podgląd pierwszych pozycji.</div></div></section>
    <section class="inventory-future"><h2>Zakres magazynu</h2><div class="inventory-future-grid"><article><strong>Stany Subiekta</strong><span>ilość fizyczna, rezerwacje, dostępność i jednostka</span></article><article><strong>Bobiny MES</strong><span>powiązanie ze zleceniami oraz szczegółami produkcji</span></article><article><strong>Historia importów</strong><span>kto, kiedy i jaki plik wprowadził do wspólnego magazynu</span></article></div></section>
  </section>`;
  const pick = root.querySelector('[data-inventory-pick]');
  const input = root.querySelector('[data-inventory-file]');
  const status = root.querySelector('[data-inventory-status]');
  const preview = root.querySelector('[data-inventory-preview]');
  pick.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    status.textContent = `Sprawdzam plik: ${file.name}`;
    status.removeAttribute('data-error');
    try {
      const text = await file.text();
      const raw = file.name.toLowerCase().endsWith('.json') ? JSON.parse(text) : parseCsv(text);
      const rows = normalizeRows(raw);
      const warehouses = new Set(rows.map((row) => row.warehouseSymbol));
      const visible = rows
        .slice(0, 100)
        .map(
          (row) =>
            `<tr><td data-label="Towar"><strong>${escapeHtml(row.symbol)}</strong><small>${escapeHtml(row.name)}</small></td><td data-label="Magazyn">${escapeHtml(row.warehouseSymbol)}<small>${escapeHtml(row.warehouseName)}</small></td><td data-label="Stan fizyczny">${escapeHtml(row.physical)} ${escapeHtml(row.unit)}</td><td data-label="Rezerwacje">${escapeHtml(row.reserved)} ${escapeHtml(row.unit)}</td><td data-label="Dostępne">${escapeHtml(row.available)} ${escapeHtml(row.unit)}</td></tr>`,
        )
        .join('');
      status.textContent = `${file.name} · poprawnych pozycji: ${rows.length} · magazynów: ${warehouses.size}. To tylko podgląd — import do wspólnej bazy MES jest w budowie.`;
      preview.innerHTML = `<div class="inventory-preview-summary"><strong>${rows.length}</strong><span>pozycji do importu</span><strong>${warehouses.size}</strong><span>magazynów</span></div><div class="inventory-table-wrap"><table class="inventory-table"><thead><tr><th>Towar</th><th>Magazyn</th><th>Stan fizyczny</th><th>Rezerwacje</th><th>Dostępne do produkcji</th></tr></thead><tbody>${visible}</tbody></table></div>${rows.length > 100 ? `<p class="inventory-import-help">Podgląd pokazuje pierwsze 100 z ${rows.length} pozycji.</p>` : ''}<button class="button" type="button" disabled>Zapisz do Magazynu MES · W budowie</button>`;
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Nie udało się odczytać pliku.';
      status.dataset.error = 'true';
      preview.innerHTML =
        '<div class="inventory-empty" role="alert">Plik nie został zaimportowany. Popraw strukturę lub format i spróbuj ponownie.</div>';
    }
  };
}
