import { sharedSession } from './shared-session.js?v=mes2-40';
import {
  core,
  thickness,
  meters,
  initialCalibrations,
  emptyData,
  summarize,
  importWorkspace,
  importOrderArchive,
} from './workspace-model.js?v=mes2-40';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const fmt = (v) => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 }).format(v || 0);
const uid = () => crypto.randomUUID();
const clone = (x) => JSON.parse(JSON.stringify(x));
const field = (label, name, value = '', type = 'text', extra = '') =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
function table(head, rows) {
  return `<div class="workspace-table"><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${esc(head[i] ?? '')}">${c}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${head.length}">Brak danych.</td></tr>`}</tbody></table></div>`;
}
export async function mountWorkspace(module, root) {
  const api = sharedSession.client,
    perm = sharedSession.permissions;
  const canEdit = perm.has(module + '.edit'),
    canDelete = perm.has(module + '.delete'),
    canConfig = perm.has(module + '.configure');
  const swm = module === 'calc-swm',
    title = swm ? 'Calc SWM' : 'Zapotrzebowanie';
  let data = emptyData(),
    version = 0,
    tab = swm ? 'calc' : 'stock',
    editing = null,
    busy = false,
    dirty = false;
  root.innerHTML = '<section class="panel">Pobieranie danych…</section>';
  const rpc = (name, body) => api.request('rpc/' + name, { method: 'POST', body });
  async function load() {
    const r = await rpc('mes2_workspace_snapshot', { p_module: module });
    data = r.data || emptyData();
    version = r.version;
    dirty = false;
    editing = null;
    render();
  }
  const button = (label, action, id = '', disabled = false) =>
    `<button type="button" class="button" data-action="${action}" data-id="${esc(id)}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
  const actions = (kind, id) =>
    button('Edytuj', 'edit:' + kind, id, !canEdit) +
    button('Usuń', 'delete:' + kind, id, !canDelete);
  const tabs = swm
    ? [
        ['calc', 'Kalkulator'],
        ['records', 'Inwentaryzacja'],
        ['cal', 'Kalibracje'],
        ['summary', 'Podsumowanie'],
      ]
    : [
        ['stock', 'Stan magazynowy'],
        ['orders', 'Zamówienie od klienta'],
        ['planning', 'Plan i powiązania'],
        ['summary', 'Zestawienie'],
        ['purchases', 'Raport zakupowy'],
        ['archive', 'Archiwum'],
      ];
  function render() {
    if (!root.isConnected) return;
    root.innerHTML = `<section class="panel workspace-module"><div class="online-section-head"><div><span class="online-kicker">OBSZAR PRACY</span><h1>${title}</h1></div><p>Dane firmowe</p></div>
  <div class="workspace-tabs">${tabs.map(([k, n]) => `<button type="button" class="button ${tab === k ? 'primary' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
  <div data-work-status role="status"></div><div data-work-body></div>
  <div class="workspace-tabs no-print">${button('Pobierz kopię JSON', 'export')}${button('Odśwież dane', 'reload')}
  ${canConfig ? '<label class="button">Importuj JSON<input type="file" accept=".json,application/json" data-import hidden></label>' : ''}
  ${button('Drukuj / PDF', 'print')}</div></section>`;
    const body = root.querySelector('[data-work-body]');
    const cal = data.calibrations || initialCalibrations(),
      papers = Object.keys(cal).sort((a, b) => a.localeCompare(b, 'pl'));
    if (swm && tab === 'calc') {
      body.innerHTML = `<h2>Kalkulator bobin</h2><p>Tuleja wewnętrzna: ${core} mm</p>${field('Średnica zewnętrzna [mm]', 'diameter', 365, 'number', 'min="130.1" step="0.1"')}<div data-calc-result></div>`;
      const calculate = () => {
        const d = Number(body.querySelector('[name=diameter]').value);
        body.querySelector('[data-calc-result]').innerHTML = table(
          ['Papier', 'Długość [m]', 'Kalibracja'],
          papers.map((p) => [
            esc(p),
            d > core ? fmt(meters(d, cal[p].thickness)) : '—',
            esc(cal[p].reference),
          ]),
        );
      };
      body.querySelector('input').oninput = calculate;
      calculate();
    } else if (swm && tab === 'cal') {
      body.innerHTML = `<h2>Kalibracje papieru</h2>${table(
        ['Papier', 'Wzorzec'],
        papers.map((p) => [esc(p), esc(cal[p].reference)]),
      )}
   <form data-form="cal">${field('Nazwa papieru', 'paper', '', 'text', 'required')}${field('Opis dostawy', 'delivery')}${field('Średnica wzorcowa [mm]', 'diameter', 365, 'number', 'min="130.1" step="0.1" required')}${field('Potwierdzona długość [m]', 'length', 5000, 'number', 'min="1" required')}<button class="button" ${canConfig ? '' : 'disabled'}>Zapisz kalibrację</button></form>`;
    } else if (swm && tab === 'records') {
      const r = (data.records || []).find((x) => x.id === editing) || {};
      body.innerHTML = `<h2>Inwentaryzacja bobin</h2><form data-form="records"><label>Papier<select name="paper">${papers.map((p) => `<option ${r.paper === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
   ${field('Średnica [mm]', 'diameter', r.diameter || 240, 'number', 'min="130.1" step="0.1" required')}${field('Liczba sztuk', 'quantity', r.quantity || 1, 'number', 'min="1" step="1" required')}
   <button class="button" ${canEdit ? '' : 'disabled'}>${editing ? 'Zapisz zmiany' : 'Dodaj pozycję'}</button> ${editing ? button('Anuluj', 'cancel') : ''}</form>
   ${table(
     ['Data', 'Papier', 'Średnica', 'Sztuki', 'Metry', 'Akcje'],
     (data.records || []).map((x) => [
       esc(x.createdAt),
       esc(x.paper),
       fmt(x.diameter),
       fmt(x.quantity),
       fmt(x.meters),
       actions('records', x.id),
     ]),
   )}`;
    } else if (swm && tab === 'summary') {
      const sums = new Map();
      for (const r of data.records || []) {
        const s = sums.get(r.paper) || { q: 0, m: 0 };
        s.q += r.quantity;
        s.m += r.meters;
        sums.set(r.paper, s);
      }
      body.innerHTML =
        '<h2>Podsumowanie inwentaryzacji</h2>' +
        table(
          ['Papier', 'Sztuki', 'Metry', 'Ekwiwalent 5000 m'],
          [...sums].map(([p, s]) => [esc(p), fmt(s.q), fmt(s.m), fmt(s.m / 5000)]),
        );
    } else if (!swm && (tab === 'stock' || tab === 'orders')) {
      const r = (data[tab] || []).find((x) => x.id === editing) || {};
      body.innerHTML = `<h2>${tab === 'stock' ? 'Stan magazynowy / po produkcji' : 'Zamówienie od klienta'}</h2><form data-form="${tab}">
   ${field('Pozycja', 'position', r.position)}${field('Nazwa', 'name', r.name, 'text', 'required')}${field('Typ', 'type', r.type)}${field('Ilość', 'quantity', r.quantity ?? 0, 'number', 'min="0" required')}
   <button class="button" ${canEdit ? '' : 'disabled'}>${editing ? 'Zapisz zmiany' : 'Dodaj pozycję'}</button> ${editing ? button('Anuluj', 'cancel') : ''}</form>
   ${table(
     ['Pozycja', 'Nazwa', 'Typ', 'Ilość', 'Akcje'],
     (data[tab] || []).map((x) => [
       esc(x.position),
       esc(x.name),
       esc(x.type),
       fmt(x.quantity),
       actions(tab, x.id),
     ]),
   )}`;
    } else if (!swm && tab === 'summary') {
      body.innerHTML =
        '<h2>Zestawienie do realizacji</h2><form data-form="archive">' +
        field('Nazwa zestawienia', 'title', '', 'text', 'required') +
        `<button class="button" ${canEdit ? '' : 'disabled'}>Zapisz do archiwum</button></form>` +
        table(
          [
            'Pozycja',
            'Nazwa',
            'Typ',
            'Stan',
            'Zamówiono',
            'Pokrycie',
            'Stan prognozowany',
            'Do zamówienia',
            'Po planie',
            'Różnica',
            'Wykonawca',
          ],
          summarize(data).map((r) => [
            esc(r.position),
            esc(r.name),
            esc(r.type),
            fmt(r.stock),
            fmt(r.order),
            fmt(r.covered),
            fmt(r.forecast),
            fmt(r.toOrder),
            fmt(r.afterPlan),
            fmt(r.difference),
            `<input data-assignment="${esc(r.key)}" value="${esc(r.executor)}" ${canEdit ? '' : 'disabled'}>`,
          ]),
        ) +
        button('Zapisz przypisania', 'assign', '', !canEdit);
    } else if (!swm && tab === 'planning') {
      const rows = summarize(data),
        options = rows
          .map(
            (r) =>
              `<option value="${esc(r.key)}">${esc([r.position, r.name, r.type].join(' · '))}</option>`,
          )
          .join('');
      const choice = (label, name) =>
        `<label>${label}<select name="${name}" required><option value="">Wybierz pozycję</option>${options}</select></label>`;
      body.innerHTML = `<h2>Planowana produkcja i korekty</h2><form data-form="planning">${choice('Pozycja', 'key')}
   ${field('Planowana produkcja', 'planned', 0, 'number', 'min="0" required')}${field('Korekta prognozy / odpad', 'correction', 0, 'number', 'required')}
   ${field('Sposób realizacji braku', 'fulfillment', 'Decyzja ręczna')}<button class="button" ${canEdit ? '' : 'disabled'}>Zapisz plan</button></form>
   ${table(
     ['Pozycja', 'Plan', 'Korekta', 'Sposób realizacji'],
     rows.map((r) => [esc(r.name), fmt(r.planned), fmt(r.correction), esc(r.fulfillment)]),
   )}
   <h2>Powiązanie półproduktu z produktem gotowym</h2><form data-form="relations">${choice('Półprodukt', 'semi_key')}${choice('Produkt gotowy', 'finished_key')}
   ${field('Przelicznik', 'factor', 1, 'number', 'min="0.0001" step="any" required')}${field('Sposób realizacji', 'fulfillment', 'Zlecić półprodukt')}
   <button class="button" ${canEdit ? '' : 'disabled'}>Dodaj powiązanie</button></form>
   ${table(
     ['Półprodukt', 'Produkt', 'Przelicznik', 'Akcja'],
     (data.relations || []).map((r) => [
       esc(r.semi_key),
       esc(r.finished_key),
       fmt(r.factor),
       button('Usuń', 'delete:relations', r.id, !canDelete),
     ]),
   )}
   <h2>Produkcja wewnętrzna</h2><form data-form="conversions">${choice('Zużywany półprodukt', 'semi_key')}${choice('Produkt gotowy', 'finished_key')}
   ${field('Zużycie', 'consume', 0, 'number', 'min="0" required')}${field('Odpad', 'waste', 0, 'number', 'min="0" required')}
   <button class="button" ${canEdit ? '' : 'disabled'}>Dodaj przeliczenie</button></form>
   ${table(
     ['Półprodukt', 'Produkt', 'Zużycie', 'Odpad', 'Akcja'],
     (data.conversions || []).map((r) => [
       esc(r.semi_key),
       esc(r.finished_key),
       fmt(r.consume),
       fmt(r.waste),
       button('Usuń', 'delete:conversions', r.id, !canDelete),
     ]),
   )}`;
    } else if (!swm && tab === 'purchases') {
      const groups = new Map();
      for (const r of summarize(data).filter((r) => r.afterPlan > 0)) {
        const label = r.executor || 'Nieprzypisane';
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(r);
      }
      body.innerHTML =
        '<h2>Co zamówić i gdzie</h2>' +
        [...groups]
          .map(
            ([label, rows]) =>
              '<h3>' +
              esc(label) +
              '</h3>' +
              table(
                ['Pozycja', 'Nazwa', 'Typ', 'Po planie', 'Sposób realizacji'],
                rows.map((r) => [
                  esc(r.position),
                  esc(r.name),
                  esc(r.type),
                  fmt(r.afterPlan),
                  esc(r.fulfillment),
                ]),
              ),
          )
          .join('') +
        (groups.size ? '' : '<p>Brak niedoborów po uwzględnieniu planu.</p>');
    } else if (!swm && tab === 'archive') {
      body.innerHTML =
        '<h2>Archiwum zestawień</h2>' +
        table(
          ['Data', 'Nazwa', 'Akcje'],
          (data.archive || []).map((x) => [
            esc(x.createdAt),
            esc(x.title),
            button('Podgląd', 'view', x.id) +
              button('Przywróć', 'restore', x.id, !canEdit) +
              button('Usuń', 'delete:archive', x.id, !canDelete),
          ]),
        );
    }
  }
  function status(msg) {
    const el = root.querySelector('[data-work-status]');
    if (el) el.textContent = msg;
  }
  async function save(next, config = false) {
    if (busy) return;
    busy = true;
    status('Zapisywanie…');
    try {
      const r = await rpc('mes2_workspace_save', {
        p_module: module,
        p_data: next,
        p_version: version,
        p_config: config,
      });
      data = r.data;
      version = r.version;
      dirty = false;
      editing = null;
      render();
      status('Zapisano w bazie firmowej.');
    } catch (e) {
      data = next;
      dirty = true;
      status('Nie zapisano: ' + e.message + ' Pobierz kopię JSON przed odświeżeniem.');
    } finally {
      busy = false;
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = module + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  root.onclick = async (e) => {
    const t = e.target.closest('[data-tab],[data-action]');
    if (!t || busy) return;
    if (t.dataset.tab) {
      tab = t.dataset.tab;
      editing = null;
      render();
      return;
    }
    const [action, kind] = t.dataset.action.split(':'),
      id = t.dataset.id;
    if (action === 'export') download();
    if (action === 'print') window.print();
    if (action === 'reload') {
      if (dirty && !confirm('Odrzucić niezapisane zmiany?')) return;
      try {
        await load();
      } catch (e) {
        status(e.message);
      }
    }
    if (action === 'edit') {
      editing = id;
      render();
    }
    if (action === 'cancel') {
      editing = null;
      render();
    }
    if (action === 'delete' && canDelete && confirm('Usunąć pozycję?')) {
      const n = clone(data);
      n[kind] = n[kind].filter((x) => x.id !== id);
      await save(n);
    }
    if (action === 'assign') {
      const n = clone(data);
      n.assignments = {};
      root
        .querySelectorAll('[data-assignment]')
        .forEach((i) => (n.assignments[i.dataset.assignment] = i.value));
      await save(n);
    }
    if (action === 'restore' && canEdit && confirm('Zastąpić bieżące pozycje danymi z archiwum?')) {
      const n = clone(data),
        a = n.archive.find((x) => x.id === id);
      if (a) {
        for (const k of [
          'stock',
          'orders',
          'assignments',
          'relations',
          'conversions',
          'planned',
          'corrections',
          'fulfillments',
        ])
          n[k] = clone(
            a[k] || (['stock', 'orders', 'relations', 'conversions'].includes(k) ? [] : {}),
          );
        await save(n);
      }
    }
    if (action === 'view') {
      const a = data.archive.find((x) => x.id === id);
      if (a) {
        const dialog = document.createElement('dialog');
        dialog.innerHTML =
          '<h2>' +
          esc(a.title) +
          '</h2>' +
          table(
            ['Pozycja', 'Nazwa', 'Do zamówienia'],
            summarize(a).map((r) => [esc(r.position), esc(r.name), fmt(r.toOrder)]),
          ) +
          '<button>Zamknij</button>';
        document.body.append(dialog);
        dialog.querySelector('button').onclick = () => dialog.close();
        dialog.onclose = () => dialog.remove();
        dialog.showModal();
      }
    }
  };
  root.onsubmit = async (e) => {
    const form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    if (busy) return;
    const f = Object.fromEntries(new FormData(form)),
      kind = form.dataset.form,
      n = clone(data);
    try {
      if (kind === 'cal') {
        if (!canConfig) return;
        n.calibrations = {
          ...(n.calibrations || initialCalibrations()),
          [f.paper.trim()]: {
            thickness: thickness(+f.diameter, +f.length),
            reference: f.delivery + ' · Ø' + f.diameter + ' mm = ' + f.length + ' m',
          },
        };
      } else if (kind === 'planning') {
        for (const k of ['planned', 'corrections', 'fulfillments']) n[k] ||= {};
        n.planned[f.key] = +f.planned;
        n.corrections[f.key] = +f.correction;
        n.fulfillments[f.key] = f.fulfillment;
      } else if (kind === 'relations' || kind === 'conversions') {
        if (f.semi_key === f.finished_key) throw Error('Wybierz dwie różne pozycje.');
        n[kind] ||= [];
        n[kind].push({ ...f, id: uid() });
      } else if (kind === 'archive') {
        const a = { id: uid(), title: f.title, createdAt: new Date().toISOString() };
        for (const k of [
          'stock',
          'orders',
          'assignments',
          'relations',
          'conversions',
          'planned',
          'corrections',
          'fulfillments',
        ])
          a[k] = clone(
            n[k] || ({ assignments: 1, planned: 1, corrections: 1, fulfillments: 1 }[k] ? {} : []),
          );
        n.archive.unshift(a);
      } else {
        const old = (n[kind] || []).find((x) => x.id === editing);
        let row = {
          ...f,
          id: old?.id || uid(),
          quantity: Number(f.quantity),
          createdAt: old?.createdAt || new Date().toISOString(),
        };
        if (kind === 'records') {
          const cal = (n.calibrations || initialCalibrations())[f.paper];
          row.diameter = +f.diameter;
          row.metersPerPiece = meters(row.diameter, cal.thickness);
          row.meters = row.metersPerPiece * row.quantity;
        }
        if (old) n[kind] = n[kind].map((x) => (x.id === editing ? row : x));
        else n[kind].unshift(row);
      }
      await save(n, kind === 'cal');
    } catch (err) {
      status(err.message);
    }
  };
  root.onchange = async (e) => {
    if (!e.target.matches('[data-import]') || !canConfig) return;
    try {
      const x = JSON.parse(await e.target.files[0].text());
      if (!swm && x.type === 'module-28-archive' && Array.isArray(x.archive)) {
        if (confirm('Dodać brakujące zestawienia do archiwum?'))
          await save(importOrderArchive(data, x.archive, uid), true);
        return;
      }
      const n = importWorkspace(module, x, uid);
      if (confirm('Zastąpić dane modułu zawartością kopii?')) await save(n, true);
    } catch (err) {
      status(err.message);
    }
  };
  try {
    await load();
  } catch (e) {
    root.innerHTML =
      '<section class="panel" role="alert">' +
      esc(e.message) +
      ' ' +
      button('Spróbuj ponownie', 'reload') +
      '</section>';
    root.querySelector('button').onclick = () => mountWorkspace(module, root);
  }
}
