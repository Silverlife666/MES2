import { warnOptional } from './error-feedback.js?v=mes2-40';
import { refreshFailed, refreshRecovered } from './error-feedback.js?v=mes2-40';
import { sharedSession } from './shared-session.js?v=mes2-40';
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=mes2-40';
import { displayEmployeeName } from './member-label.js?v=mes2-40';
// ATM · Cięcie stosów — lokalny moduł demonstracyjny z importem archiwum 1.0.
const KEY = 'emburn-mes-2-demo-atm-v1';
const FORMAT = 'system-zarzadzania-produkcja/work-settlement-archive';
const escapeHtml = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const number = (v) => Number(v) || 0;
const fmt = (v) => number(v).toLocaleString('pl-PL', { maximumFractionDigits: 2 });
const minutes = (v) => {
  v = Math.max(0, Math.trunc(number(v)));
  return `${Math.floor(v / 60)} godz. ${v % 60} min`;
};
const defaults = {
  entries: [],
  changeovers: [],
  log: [],
  config: {
    company: '',
    footer: '',
    employees: ['Adrian', 'Klaudia', 'Jola', 'Bożena', 'Oliwia', 'Kamila', 'Paulina'],
    activities: ['Stosy ucięte', 'Rolki nakręcone', 'Pakowanie', 'Kontrola jakości', 'Inne'],
    units: ['szt.', 'rolki', 'kg', 'palety', 'godz.'],
    shifts: ['I zmiana', 'II zmiana', 'III zmiana', '—'],
    paperTypes: [
      'Papier powlekany',
      'Papier niepowlekany',
      'Kraft',
      'Makulaturowy',
      'Tektura',
      'Inny',
    ],
  },
};

export async function mountAtm(root) {
  let state,
    saved,
    saving = false;
  root.innerHTML = '<section class="panel">Wczytywanie ATM ze wspólnej bazy…</section>';
  async function load() {
    const snap = await sharedSession.client.request('rpc/mes2_atm_snapshot', {
      method: 'POST',
      body: {},
    });
    state = {
      ...structuredClone(defaults),
      entries: snap.entries || [],
      changeovers: snap.changeovers || [],
      log: snap.log || [],
      config: { ...structuredClone(defaults.config), ...snap.config },
    };
    saved = structuredClone(state);
  }
  try {
    await load();
  } catch (e) {
    root.innerHTML = '<section class="panel" role="alert">' + escapeHtml(e.message) + '</section>';
    return;
  }
  let tab = 'entries',
    editingEntry = '',
    editingChange = '',
    viewMode = 'group',
    filters = { q: '', emp: '', paper: '', act: '', from: '', to: '' },
    activeOrder = '';
  const permission = {
    'entry.add': 'atm.entry.add',
    'entry.edit': 'atm.entry.edit',
    'entry.delete': 'atm.entry.delete',
    'co.add': 'atm.changeover.add',
    'co.edit': 'atm.changeover.edit',
    'co.delete': 'atm.changeover.delete',
    report: 'atm.reports.view',
    export: 'atm.reports.export',
    data: 'atm.data.manage',
    calc: 'atm.calculator.view',
    config: 'atm.config.manage',
    log: 'atm.log.view',
  };
  const can = (x) => sharedSession.permissions.has(permission[x]),
    status = (t) => {
      const el = root.querySelector('#atm-status');
      if (el) el.textContent = t;
    };
  function save(action) {
    if (saving) {
      status('Poczekaj na zapis.');
      return false;
    }
    const changes = [];
    for (const [field, kind] of [
      ['entries', 'entry'],
      ['changeovers', 'co'],
    ]) {
      const before = new Map(saved[field].map((x) => [x.id, x]));
      for (const row of state[field]) {
        const old = before.get(row.id);
        if (!old)
          changes.push({ kind, op: action.startsWith('Import') ? 'import' : 'insert', data: row });
        else if (JSON.stringify(old) !== JSON.stringify(row))
          changes.push({ kind, op: 'update', data: row });
      }
      for (const row of saved[field])
        if (!state[field].some((x) => x.id === row.id))
          changes.push({ kind, op: 'delete', data: { id: row.id } });
    }
    if (JSON.stringify(state.config) !== JSON.stringify(saved.config))
      changes.push({ op: 'config', data: state.config });
    if (!changes.length) return true;
    saving = true;
    root.inert = true;
    void (async () => {
      try {
        await sharedSession.client.request('rpc/mes2_atm_apply', {
          method: 'POST',
          body: { p_changes: changes },
        });
        await load();
        render();
        status('');
      } catch (e) {
        try {
          await load();
        } catch {
          state = structuredClone(saved);
        }
        render();
        status('Nie udało się potwierdzić zapisu. ' + e.message);
      } finally {
        saving = false;
        dirty = false;
        root.inert = false;
      }
    })();
    return true;
  }
  const employees = () => state.config.employees,
    activityOptions = () => state.config.activities,
    shiftOptions = () => state.config.shifts;
  const optionList = (xs, v) =>
    xs
      .map(
        (x) =>
          `<option value="${escapeHtml(x)}" ${String(v) === String(x) ? 'selected' : ''}>${escapeHtml(displayEmployeeName(x))}</option>`,
      )
      .join('');
  const values = (obj) => Object.fromEntries(new FormData(obj).entries());
  const entriesFiltered = () => {
    const q = filters.q.trim().toLocaleLowerCase('pl');
    return state.entries
      .map((x, i) => ({ x, i }))
      .filter(
        ({ x }) =>
          (!filters.emp || x.employee === filters.emp) &&
          (!filters.paper || x.paper_name === filters.paper) &&
          (!filters.act || x.activity === filters.act) &&
          (!filters.from || x.date >= filters.from) &&
          (!filters.to || x.date <= filters.to) &&
          (!q ||
            [
              x.date,
              x.employee,
              x.activity,
              x.paper_name,
              x.paper_type,
              x.notes,
              x.order_id,
              x.shift,
            ]
              .join(' ')
              .toLocaleLowerCase('pl')
              .includes(q)),
      );
  };
  const monthGroups = (list) => {
    const m = new Map();
    list.forEach((x) => {
      const month = String(x.date || 'Bez daty').slice(0, 7),
        key = `${x.paper_name || 'Nieokreślony papier'}|${x.paper_type || 'Inny'}`;
      if (!m.has(month)) m.set(month, new Map());
      const papers = m.get(month);
      if (!papers.has(key)) papers.set(key, []);
      papers.get(key).push(x);
    });
    return [...m.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, papers]) => [
        month,
        [...papers.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      ]);
  };
  function render() {
    const filtered = entriesFiltered().map((x) => x.x),
      tabs = [
        ['entries', 'Wpisy pracy'],
        ['changeovers', 'Przezbrojenia'],
        ['reports', 'Raporty'],
        ['data', 'Import / eksport'],
        ['calc', 'Kalkulator'],
        ['config', 'Konfiguracja'],
        ['log', 'Log'],
      ]
        .filter(([id]) => id !== 'config' || can('config'))
        .filter(([id]) => id !== 'log' || can('log'))
        .filter(([id]) => id !== 'reports' || can('report'))
        .filter(([id]) => id !== 'data' || can('data'))
        .filter(([id]) => id !== 'calc' || can('calc'));
    if (!tabs.some((x) => x[0] === tab)) tab = tabs[0]?.[0] || 'entries';
    root.innerHTML = `${moduleHeading('ATM · Cięcie stosów', null, 'Rejestruj cięcie, odpady i przezbrojenia.')}
 <section class="panel"><label>Aktywne zlecenie (opcjonalnie)<input id="atm-active-order" value="${escapeHtml(activeOrder)}" placeholder="Numer lub nazwa"></label></section><nav class="card-tabs">${tabs.map(([id, n]) => `<button data-atm-tab="${id}" class="${tab === id ? 'active' : ''}">${n}</button>`).join('')}</nav><div class="atm-main">${tab === 'entries' ? entriesView(filtered) : tab === 'changeovers' ? changeoversView() : tab === 'reports' ? reportsView(filtered) : tab === 'data' ? dataView() : tab === 'calc' ? calcView() : tab === 'config' ? configView() : logView()}</div><p id="atm-status" class="packing-status" aria-live="polite"></p>`;
    root.querySelectorAll('.atm-main .packing-table-wrap table').forEach((table) => {
      const labels = [...table.querySelectorAll('thead th')].map((cell) => cell.textContent.trim());
      table.querySelectorAll('tbody tr').forEach((row) => {
        [...row.querySelectorAll(':scope > td')].forEach((cell, index) => {
          if (!cell.hasAttribute('colspan') && labels[index]) cell.dataset.label = labels[index];
        });
      });
    });
    bindModuleLogout(root);
    bind();
  }
  function entriesView(list) {
    const total = list.reduce((s, x) => s + number(x.quantity), 0),
      waste = list.reduce((s, x) => s + number(x.waste_quantity), 0),
      duration = list.reduce((s, x) => s + number(x.duration_minutes), 0),
      stats = [
        ['Wpisy pracy', list.length],
        ['Przezbrojenia', state.changeovers.length],
        ['Wykonano', fmt(total)],
        ['Odpad', fmt(waste)],
        ['Udział odpadu', total ? `${fmt((waste / total) * 100)}%` : '0%'],
        ['Czas pracy', minutes(duration)],
      ];
    const entry = state.entries.find((x) => x.id === editingEntry);
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">ARCHIWUM PRODUKCJI</span><h2>Filtry i sortowanie</h2><p>Widok można grupować według miesiąca i papieru, jak w raporcie wersji 1.0.</p></div></div><div class="atm-filter-grid"><label>Szukaj<input id="atm-search" value="${escapeHtml(filters.q)}" placeholder="pracownik, papier, uwagi…"></label><label>Pracownik<select id="atm-emp-filter"><option value="">Wszyscy</option>${optionList([...new Set(state.entries.map((x) => x.employee).filter(Boolean))].sort(), filters.emp)}</select></label><label>Papier<select id="atm-paper-filter"><option value="">Wszystkie</option>${optionList([...new Set(state.entries.map((x) => x.paper_name).filter(Boolean))].sort(), filters.paper)}</select></label><label>Czynność<select id="atm-act-filter"><option value="">Wszystkie</option>${optionList([...new Set(state.entries.map((x) => x.activity).filter(Boolean))].sort(), filters.act)}</select></label><label>Data od<input type="date" id="atm-from" value="${filters.from}"></label><label>Data do<input type="date" id="atm-to" value="${filters.to}"></label></div><div class="card-form-actions"><button data-atm-quick="month">Ten miesiąc</button><button data-atm-quick="prev">Poprzedni miesiąc</button><button data-atm-quick="30">Ostatnie 30 dni</button><button data-atm-action="clear-filter">Wyczyść filtry</button><button data-atm-action="csv">CSV wpisów (widok z filtrów)</button></div><p class="panel-note">Wyświetlono ${list.length} wpisów z ${state.entries.length}.</p></section><div class="atm-kpis">${stats.map(([a, b]) => `<div class="atm-kpi"><small>${a}</small><b>${b}</b></div>`).join('')}</div>${can('entry.add') ? entryForm(entry) : ''}<section class="panel"><div class="online-section-head"><div><h2>Wpisy archiwum</h2><p>Grupy: miesiąc → papier. Dane zachowują pola eksportu z wersji 1.0.</p></div><select id="atm-view"><option value="group" ${viewMode === 'group' ? 'selected' : ''}>Grupy: miesiąc → papier</option><option value="flat" ${viewMode === 'flat' ? 'selected' : ''}>Jedna lista</option></select></div>${list.length ? entryGroups(list) : '<p class="panel-note">Brak wpisów spełniających filtry.</p>'}</section>`;
  }
  function entryForm(e) {
    return `<section class="panel"><h2>${e ? 'Edytuj wpis' : 'Dodaj wpis pracy'}</h2><form id="atm-entry-form"><div class="atm-form-grid"><label>Data<input name="date" type="date" value="${escapeHtml(e?.date || today())}" required></label><label>Pracownik<input value="${escapeHtml(displayEmployeeName(e?.employee || sharedSession.member?.email || ''))}" readonly required><input type="hidden" name="employee" value="${escapeHtml(e?.employee || sharedSession.member?.email || '')}"><datalist id="atm-employees">${employees()
      .map((x) => `<option value="${escapeHtml(x)}">`)
      .join(
        '',
      )}</datalist></label><label>Czynność<select name="activity">${optionList(activityOptions(), e?.activity || activityOptions()[0])}</select></label><label>Ilość wykonana<input name="quantity" type="number" min="0" step="1" value="${number(e?.quantity)}"></label><label>Ilość odpadu<input name="waste_quantity" type="number" min="0" step="1" value="${number(e?.waste_quantity)}"></label><label>Jednostka<select name="unit">${optionList(state.config.units, e?.unit || state.config.units[0])}</select></label><label>Zmiana<select name="shift">${optionList(shiftOptions(), e?.shift || shiftOptions()[0])}</select></label><label>Czas pracy [min]<input name="duration_minutes" type="number" min="0" step="5" value="${number(e?.duration_minutes)}"></label><label>Rodzaj papieru<select name="paper_type">${optionList(state.config.paperTypes, e?.paper_type || state.config.paperTypes.at(-1))}</select></label><label>Nazwa papieru<input name="paper_name" list="atm-paper-names" value="${escapeHtml(e?.paper_name || '')}" required><datalist id="atm-paper-names">${[...new Set(state.entries.map((x) => x.paper_name).filter(Boolean))].map((x) => `<option value="${escapeHtml(x)}">`).join('')}</datalist></label><label class="atm-check"><input name="link" type="checkbox" ${e?.order_id ? 'checked' : ''}>Przypisz do aktywnego zlecenia</label><label class="atm-wide">Uwagi<textarea name="notes" rows="3">${escapeHtml(e?.notes || '')}</textarea></label></div><div class="card-form-actions"><button class="button">${e ? 'Zapisz zmiany' : 'Dodaj wpis'}</button>${e ? '<button type="button" data-atm-action="cancel-entry">Anuluj edycję</button>' : ''}</div></form></section>`;
  }
  function entryGroups(list) {
    const view = root.querySelector('#atm-view')?.value || 'group';
    const groups =
      view === 'group'
        ? monthGroups(list)
        : [['Archiwum', [['Wszystkie|', list.map((x) => [x, 0])]]]];
    return groups
      .map(
        ([month, papers]) =>
          `<section class="panel"><h3>${escapeHtml(month === 'Archiwum' ? month : `MIESIĄC: ${month}`)}</h3>${papers
            .map(([key, rows]) => {
              const [name, type] = key.split('|');
              return `<h4 class="atm-paper-heading">Papier: <b>${escapeHtml(name)}</b> · Rodzaj: ${escapeHtml(type)}</h4><div class="packing-table-wrap"><table><thead><tr><th>Data</th><th>Pracownik</th><th>Czynność</th><th>Ilość wykonana</th><th>Ilość odpadu</th><th>Jednostka</th><th>Zmiana</th><th>Czas (min)</th><th>Uwagi</th><th>Akcje</th></tr></thead><tbody>${rows
                .map((entry, i) => {
                  const x = Array.isArray(entry) ? entry[0] : entry,
                    index = Array.isArray(entry) ? entry[1] : state.entries.indexOf(x);
                  return `<tr><td>${escapeHtml(x.date)}</td><td>${escapeHtml(displayEmployeeName(x.employee))}</td><td>${escapeHtml(x.activity)}</td><td>${fmt(x.quantity)}</td><td>${fmt(x.waste_quantity)}</td><td>${escapeHtml(x.unit)}</td><td>${escapeHtml(x.shift)}</td><td>${fmt(x.duration_minutes)}</td><td>${escapeHtml(x.notes || '—')}</td><td>${can('entry.edit') ? `<button data-atm-edit-entry="${escapeHtml(x.id)}">Edytuj</button>` : ''} ${can('entry.delete') ? `<button class="danger" data-atm-delete-entry="${escapeHtml(x.id)}">Usuń</button>` : ''}</td></tr>`;
                })
                .join('')}</tbody></table></div>`;
            })
            .join('')}</section>`,
      )
      .join('');
  }
  function changeoversView() {
    const co = state.changeovers.find((x) => x.id === editingChange);
    return `${
      (co ? can('co.edit') : can('co.add'))
        ? `<section class="panel"><span class="eyebrow">USTAWIENIE MASZYNY</span><h2>${co ? 'Edytuj przezbrojenie' : 'Przezbrojenia ATM'}</h2><form id="atm-co-form"><div class="atm-form-grid"><label>Data przezbrojenia<input name="date" type="date" value="${escapeHtml(co?.date || today())}" required></label><label>Pracownik<input value="${escapeHtml(displayEmployeeName(co?.employee || sharedSession.member?.email || ''))}" readonly required><input type="hidden" name="employee" value="${escapeHtml(co?.employee || sharedSession.member?.email || '')}"><datalist id="atm-employees">${employees()
            .map((x) => `<option value="${escapeHtml(x)}">`)
            .join(
              '',
            )}</datalist></label><label>Maszyna / stanowisko<input name="machine" value="${escapeHtml(co?.machine || 'ATM')}" required></label><label>Następne zlecenie<input name="next_order" value="${escapeHtml(co?.next_order || '')}" required></label><label>Czas przezbrojenia [min]<input name="duration_minutes" type="number" min="1" step="5" value="${number(co?.duration_minutes)}" required></label><label class="atm-check"><input name="link" type="checkbox" ${co?.order_id ? 'checked' : ''}>Przypisz do aktywnego zlecenia</label><label class="atm-wide">Uwagi do przezbrojenia<textarea name="notes" rows="3">${escapeHtml(co?.notes || '')}</textarea></label></div><div class="card-form-actions"><button class="button">${co ? 'Zapisz zmiany' : 'Dodaj przezbrojenie'}</button>${co ? '<button type="button" data-atm-action="cancel-co">Anuluj edycję</button>' : ''}</div></form></section>`
        : ''
    }<section class="panel"><h2>Lista przezbrojeń</h2>${state.changeovers.length ? `<div class="packing-table-wrap"><table><thead><tr><th>Data</th><th>Pracownik</th><th>Maszyna</th><th>Następne zlecenie</th><th>Czas (min)</th><th>Uwagi</th><th>Zlecenie</th><th>Akcje</th></tr></thead><tbody>${state.changeovers.map((x) => `<tr><td>${escapeHtml(x.date)}</td><td>${escapeHtml(displayEmployeeName(x.employee))}</td><td>${escapeHtml(x.machine)}</td><td>${escapeHtml(x.next_order)}</td><td>${fmt(x.duration_minutes)}</td><td>${escapeHtml(x.notes || '—')}</td><td>${escapeHtml(x.order_id || '—')}</td><td>${can('co.edit') ? `<button data-atm-edit-co="${escapeHtml(x.id)}">Edytuj</button>` : ''} ${can('co.delete') ? `<button class="danger" data-atm-delete-co="${escapeHtml(x.id)}">Usuń</button>` : ''}</td></tr>`).join('')}</tbody></table></div><p><b>Liczba przezbrojeń:</b> ${state.changeovers.length} · <b>Łączny czas:</b> ${minutes(state.changeovers.reduce((s, x) => s + number(x.duration_minutes), 0))}</p>` : '<p class="panel-note">Brak zapisanych przezbrojeń.</p>'}</section>`;
  }
  function paperSummary(list) {
    const m = new Map();
    list.forEach((x) => {
      const k = x.paper_name || 'Nieokreślony papier',
        v = m.get(k) || { count: 0, q: 0, w: 0, d: 0, unit: x.unit || 'szt.' };
      v.count++;
      v.q += number(x.quantity);
      v.w += number(x.waste_quantity);
      v.d += number(x.duration_minutes);
      m.set(k, v);
    });
    return [...m.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => ({ name: k, ...v }));
  }
  function reportsView(list) {
    const sums = paperSummary(list),
      co = state.changeovers;
    return `<section class="panel"><span class="eyebrow">RAPORTY DO PLIKU</span><h2>Raporty PDF</h2><p>Raport zachowuje szczegółowe zestawienia z 1.0: miesiąc → papier → wpisy, podsumowanie według papieru oraz przezbrojenia.</p><div class="card-form-actions"><button class="button" data-atm-action="pdf-all">Pobierz pełny raport archiwum (PDF)</button><button class="button" data-atm-action="pdf-filter">Pobierz raport według filtrów (PDF)</button>${activeOrder ? '<button class="button" data-atm-action="pdf-order">Pobierz raport aktywnego zlecenia (PDF)</button>' : ''}</div><p class="panel-note">${list.length} wpisów · ${co.length} przezbrojeń</p></section><section class="panel"><h2>Podsumowanie według nazwy papieru</h2>${sums.length ? sums.map((s) => `<div class="atm-summary-item"><b>Nazwa papieru: ${escapeHtml(s.name)}</b><ol><li>Liczba wpisów: <b>${s.count}</b></li><li>Ilość wykonana: <b>${fmt(s.q)} ${escapeHtml(s.unit)}</b></li><li>Ilość odpadu: <b>${fmt(s.w)} ${escapeHtml(s.unit)}</b></li><li>Czas pracy: <b>${minutes(s.d)}</b></li></ol></div>`).join('') : '<p class="panel-note">Brak danych.</p>'}</section>`;
  }
  function dataView() {
    return `<section class="panel"><span class="eyebrow">PRZENOSZENIE ARCHIWUM</span><h2>Import / eksport JSON</h2><p>Eksport jest zgodny z archiwum ATM z wersji 1.0. Import scala dane, zachowuje istniejące wpisy i pomija identyczne rekordy.</p><div class="card-form-actions"><button class="button" data-atm-action="export-json">Eksportuj całe archiwum (JSON)</button><button type="button" class="button" data-atm-action="import-local">Importuj dane tej przeglądarki</button><label class="button button-secondary">Wczytaj plik importu (JSON)<input type="file" id="atm-import" accept="application/json,.json" hidden></label></div><div id="atm-import-preview" class="panel-note"></div><button class="button" id="atm-import-confirm" hidden>Scal dane z archiwum</button></section>`;
  }
  function calcView() {
    return `<section class="panel"><span class="eyebrow">NARZĘDZIE POMOCNICZE</span><h2>Kalkulator cięcia stosów</h2><p>Obliczenie planowanej liczby arkuszy dla liczby stosów i arkuszy w stosie.</p><form id="atm-calc-form" class="atm-form-grid"><label>Liczba stosów<input name="stacks" type="number" min="0" value="0"></label><label>Arkuszy w stosie<input name="sheets" type="number" min="1" value="500"></label><label>Planowany odpad [%]<input name="waste" type="number" min="0" step="0.1" value="0"></label><button class="button">Oblicz</button></form><div id="atm-calc-result" class="atm-kpis"></div><p class="panel-note">Wynik jest szacunkiem do planowania i nie zapisuje wpisu produkcyjnego.</p></section>`;
  }
  function configView() {
    return `<section class="panel"><h2>Konfiguracja ATM</h2><form id="atm-config-form"><div class="atm-form-grid"><label>Nazwa firmy w raporcie<input name="company" value="${escapeHtml(state.config.company)}"></label><label>Stopka raportu<input name="footer" value="${escapeHtml(state.config.footer)}"></label><label>Pracownicy<textarea name="employees">${escapeHtml(state.config.employees.join(', '))}</textarea></label><label>Czynności<textarea name="activities">${escapeHtml(state.config.activities.join(', '))}</textarea></label><label>Jednostki<textarea name="units">${escapeHtml(state.config.units.join(', '))}</textarea></label><label>Zmiany<textarea name="shifts">${escapeHtml(state.config.shifts.join(', '))}</textarea></label><label>Rodzaje papieru<textarea name="paperTypes">${escapeHtml(state.config.paperTypes.join(', '))}</textarea></label></div><button class="button">Zapisz konfigurację</button></form></section>`;
  }
  function logView() {
    return `<section class="panel"><h2>Dziennik zmian</h2>${state.log.length ? `<div class="packing-table-wrap"><table><thead><tr><th>Czas</th><th>Konto</th><th>Akcja</th><th>Szczegóły</th></tr></thead><tbody>${state.log.map((x) => `<tr><td>${new Date(x.at).toLocaleString('pl-PL')}</td><td>${escapeHtml(x.role)}</td><td>${escapeHtml(x.action)}</td><td>${escapeHtml(x.info)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="panel-note">Brak zdarzeń.</p>'}</section>`;
  }
  function bind() {
    root.querySelectorAll('[data-atm-tab]').forEach(
      (x) =>
        (x.onclick = () => {
          tab = x.dataset.atmTab;
          render();
        }),
    );
    root.querySelectorAll('.atm-filter-grid input,.atm-filter-grid select').forEach((x) =>
      x.addEventListener('change', () => {
        filters = {
          q: root.querySelector('#atm-search').value,
          emp: root.querySelector('#atm-emp-filter').value,
          paper: root.querySelector('#atm-paper-filter').value,
          act: root.querySelector('#atm-act-filter').value,
          from: root.querySelector('#atm-from').value,
          to: root.querySelector('#atm-to').value,
        };
        render();
      }),
    );
    root.querySelectorAll('[data-atm-quick]').forEach(
      (b) =>
        (b.onclick = () => {
          const now = new Date(),
            iso = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
            from = root.querySelector('#atm-from'),
            to = root.querySelector('#atm-to');
          if (b.dataset.atmQuick === 'month') {
            filters.from = iso(new Date(now.getFullYear(), now.getMonth(), 1));
            filters.to = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
          } else if (b.dataset.atmQuick === 'prev') {
            filters.from = iso(new Date(now.getFullYear(), now.getMonth() - 1, 1));
            filters.to = iso(new Date(now.getFullYear(), now.getMonth(), 0));
          } else {
            filters.to = iso(now);
            filters.from = iso(new Date(now.getTime() - 29 * 86400000));
          }
          render();
        }),
    );
    root.querySelector('#atm-view')?.addEventListener('change', (e) => {
      viewMode = e.target.value;
      render();
    });
    root.querySelector('#atm-active-order')?.addEventListener('change', (e) => {
      activeOrder = e.target.value.trim();
    });
    root.querySelector('#atm-entry-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!can(editingEntry ? 'entry.edit' : 'entry.add')) return status('Brak uprawnień.');
      const v = values(e.currentTarget),
        old = state.entries.find((x) => x.id === editingEntry),
        r = {
          ...(old || {}),
          id: old?.id || crypto.randomUUID?.() || `atm-${Date.now()}`,
          date: v.date,
          employee: v.employee.trim(),
          activity: v.activity,
          quantity: number(v.quantity),
          waste_quantity: number(v.waste_quantity),
          unit: v.unit,
          shift: v.shift,
          duration_minutes: number(v.duration_minutes),
          paper_type: v.paper_type,
          paper_name: v.paper_name.trim(),
          order_id: v.link ? activeOrder : '',
          notes: v.notes.trim(),
        };
      if (!r.employee || !r.paper_name || (!r.quantity && !r.waste_quantity))
        return status('Podaj pracownika, papier oraz ilość wykonaną lub odpadu.');
      if (v.link && !activeOrder) return status('Wpisz aktywne zlecenie w nagłówku modułu.');
      if (old) state.entries[state.entries.indexOf(old)] = r;
      else state.entries.push(r);
      if (!save(old ? 'Edycja wpisu' : 'Dodanie wpisu', r.paper_name)) {
        return;
      }
      editingEntry = '';
      render();
    });
    root.querySelector('#atm-co-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!can(editingChange ? 'co.edit' : 'co.add')) return status('Brak uprawnień.');
      const v = values(e.currentTarget);
      if (
        !v.employee.trim() ||
        !v.machine.trim() ||
        !v.next_order.trim() ||
        number(v.duration_minutes) <= 0
      )
        return status('Uzupełnij pracownika, maszynę, następne zlecenie i czas.');
      const old = state.changeovers.find((x) => x.id === editingChange),
        co = {
          ...(old || {}),
          id: old?.id || crypto.randomUUID?.() || `co-${Date.now()}`,
          date: v.date,
          employee: v.employee.trim(),
          machine: v.machine.trim(),
          next_order: v.next_order.trim(),
          duration_minutes: number(v.duration_minutes),
          order_id: v.link ? activeOrder : '',
          notes: v.notes.trim(),
        };
      if (v.link && !activeOrder) return status('Wpisz aktywne zlecenie w nagłówku modułu.');
      if (old) state.changeovers[state.changeovers.indexOf(old)] = co;
      else state.changeovers.push(co);
      if (save(old ? 'Edycja przezbrojenia' : 'Dodanie przezbrojenia', v.machine)) {
        editingChange = '';
        render();
      }
    });
    root.querySelectorAll('[data-atm-edit-entry]').forEach(
      (b) =>
        (b.onclick = () => {
          editingEntry = b.dataset.atmEditEntry;
          tab = 'entries';
          render();
        }),
    );
    root.querySelectorAll('[data-atm-delete-entry]').forEach(
      (b) =>
        (b.onclick = () => {
          if (!can('entry.delete') || !confirm('Usunąć wpis?')) return;
          const x = state.entries.find((v) => v.id === b.dataset.atmDeleteEntry);
          state.entries = state.entries.filter((v) => v.id !== b.dataset.atmDeleteEntry);
          save('Usunięcie wpisu', x?.paper_name);
          render();
        }),
    );
    root.querySelectorAll('[data-atm-edit-co]').forEach(
      (b) =>
        (b.onclick = () => {
          editingChange = b.dataset.atmEditCo;
          tab = 'changeovers';
          render();
        }),
    );
    root.querySelectorAll('[data-atm-delete-co]').forEach(
      (b) =>
        (b.onclick = () => {
          if (!can('co.delete') || !confirm('Usunąć przezbrojenie?')) return;
          const x = state.changeovers.find((v) => v.id === b.dataset.atmDeleteCo);
          state.changeovers = state.changeovers.filter((v) => v.id !== b.dataset.atmDeleteCo);
          save('Usunięcie przezbrojenia', x?.machine);
          render();
        }),
    );
    root.querySelectorAll('[data-atm-action]').forEach(
      (b) =>
        (b.onclick = () => {
          const act = b.dataset.atmAction;
          if (act === 'import-local') {
            if (!can('data')) return;
            try {
              const raw = localStorage.getItem('emburn-mes-2-demo-atm-v1');
              if (!raw) return status('Brak lokalnej kopii ATM.');
              const local = JSON.parse(raw),
                entries = Array.isArray(local.entries) ? local.entries : [],
                changes = Array.isArray(local.changeovers) ? local.changeovers : [];
              const e = mergeCount(state.entries, entries),
                c = mergeCount(state.changeovers, changes);
              if (!e.add && !c.add) return status('Brak nowych rekordów.');
              if (
                !confirm('Dodać ' + e.add + ' wpisów i ' + c.add + ' przezbrojeń do bazy firmowej?')
              )
                return;
              mergeInto(state.entries, entries);
              mergeInto(state.changeovers, changes);
              if (save('Import lokalnej kopii')) render();
            } catch (e) {
              status('Nie udało się odczytać kopii: ' + e.message);
            }
            return;
          }
          if (act === 'cancel-entry') {
            editingEntry = '';
            render();
          } else if (act === 'cancel-co') {
            editingChange = '';
            render();
          } else if (act === 'clear-filter') {
            filters = { q: '', emp: '', paper: '', act: '', from: '', to: '' };
            render();
          } else if (act === 'csv') csv(entriesFiltered().map((x) => x.x));
          else if (act === 'export-json') exportJson();
          else if (act === 'pdf-all') pdf(state.entries, state.changeovers, 'pełne archiwum');
          else if (act === 'pdf-filter')
            pdf(
              entriesFiltered().map((x) => x.x),
              state.changeovers.filter(
                (x) =>
                  (!filters.emp || x.employee === filters.emp) &&
                  (!filters.from || x.date >= filters.from) &&
                  (!filters.to || x.date <= filters.to),
              ),
              `bieżące filtry (${filters.from || '…'} – ${filters.to || '…'})`,
            );
          else if (act === 'pdf-order')
            pdf(
              state.entries.filter((x) => x.order_id === activeOrder),
              state.changeovers.filter((x) => x.order_id === activeOrder),
              `zlecenie ${activeOrder}`,
            );
        }),
    );
    root.querySelector('#atm-import')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const parsed = parseImport(await file.text()),
          mergedE = mergeCount(state.entries, parsed.entries),
          mergedC = mergeCount(state.changeovers, parsed.changeovers);
        root.dataset.importPayload = JSON.stringify(parsed);
        root.querySelector('#atm-import-preview').textContent =
          `Archiwum zawiera ${parsed.entries.length} wpisów i ${parsed.changeovers.length} przezbrojeń. Do dodania: ${mergedE.add} wpisów, ${mergedC.add} przezbrojeń. Duplikaty: ${mergedE.dup + mergedC.dup}.`;
        root.querySelector('#atm-import-confirm').hidden = !(mergedE.add || mergedC.add);
      } catch (err) {
        status(err.message);
      }
    });
    root.querySelector('#atm-import-confirm')?.addEventListener('click', () => {
      try {
        const p = JSON.parse(root.dataset.importPayload || '{}'),
          a = mergeInto(state.entries, p.entries),
          c = mergeInto(state.changeovers, p.changeovers);
        if (
          save(
            'Import 1.0 JSON',
            `${a.add} wpisów, ${c.add} przezbrojeń; duplikaty ${a.dup + c.dup}`,
          )
        ) {
          render();
        }
      } catch (err) {
        status(err.message);
      }
    });
    root.querySelector('#atm-config-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = values(e.currentTarget),
        split = (k) =>
          v[k]
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
      state.config = {
        ...state.config,
        company: v.company,
        footer: v.footer,
        employees: split('employees'),
        activities: split('activities'),
        units: split('units'),
        shifts: split('shifts'),
        paperTypes: split('paperTypes'),
      };
      if (save('Zmiana konfiguracji')) {
        render();
      }
    });
    root.querySelector('#atm-calc-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = values(e.currentTarget),
        sheets = Math.floor(number(v.stacks) * number(v.sheets)),
        waste = Math.ceil((sheets * number(v.waste)) / 100);
      root.querySelector('#atm-calc-result').innerHTML =
        `<div class="atm-kpi"><small>Arkusze planowane</small><b>${fmt(sheets)}</b></div><div class="atm-kpi"><small>Szacowany odpad</small><b>${fmt(waste)}</b></div><div class="atm-kpi"><small>Arkusze netto</small><b>${fmt(Math.max(0, sheets - waste))}</b></div>`;
    });
  }
  function parseImport(text) {
    let p;
    try {
      p = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      throw Error('Plik importu nie jest poprawnym JSON UTF-8.');
    }
    if (!p || typeof p !== 'object' || Array.isArray(p))
      throw Error('Plik importu musi zawierać obiekt archiwum.');
    if (p.format !== FORMAT || p.version !== 1)
      throw Error('To nie jest obsługiwany eksport archiwum z ATM 1.0.');
    if (!Array.isArray(p.entries) || !Array.isArray(p.changeovers))
      throw Error('Brakuje tablic wpisów pracy lub przezbrojeń.');
    const clean = (a) => a.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
    return { entries: clean(p.entries), changeovers: clean(p.changeovers) };
  }
  const stable = (x) =>
      Array.isArray(x)
        ? x.map(stable)
        : x && typeof x === 'object'
          ? Object.fromEntries(
              Object.keys(x)
                .sort()
                .map((k) => [k, stable(x[k])]),
            )
          : x,
    fingerprint = (x) => {
      const copy = { ...x };
      delete copy.id;
      return JSON.stringify(stable(copy));
    },
    mergeCount = (base, incoming) => {
      const set = new Set(base.map(fingerprint));
      let add = 0,
        dup = 0;
      incoming.forEach((x) => (set.has(fingerprint(x)) ? dup++ : (set.add(fingerprint(x)), add++)));
      return { add, dup };
    },
    mergeInto = (base, incoming) => {
      const seen = new Set(base.map(fingerprint));
      let add = 0,
        dup = 0;
      incoming.forEach((x) => {
        const key = fingerprint(x);
        if (seen.has(key)) {
          dup++;
          return;
        }
        base.push({ ...x, id: x.id || crypto.randomUUID?.() || `import-${Date.now()}-${add}` });
        seen.add(key);
        add++;
      });
      return { add, dup };
    };
  function exportJson() {
    if (!can('data')) return status('Brak uprawnień do eksportu archiwum.');
    const payload = {
      format: FORMAT,
      version: 1,
      exported_at: new Date().toISOString().slice(0, 19),
      entries: state.entries,
      changeovers: state.changeovers,
    };
    download(
      JSON.stringify(payload, null, 2),
      `archiwum_rozliczen_pracy_${today()}.json`,
      'application/json',
    );
    save('Eksport JSON', `${state.entries.length} wpisów, ${state.changeovers.length} przezbrojeń`);
    status('Pobrano archiwum JSON zgodne z 1.0.');
  }
  function download(content, name, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function csv(list) {
    if (!can('export')) return status('Brak uprawnień do eksportu CSV.');
    const q = (x) => '"' + String(x ?? '').replace(/"/g, '""') + '"',
      head = [
        'Data',
        'Pracownik',
        'Czynność',
        'Papier',
        'Rodzaj papieru',
        'Ilość wykonana',
        'Ilość odpadu',
        'Jednostka',
        'Zmiana',
        'Czas (min)',
        'Zlecenie',
        'Uwagi',
      ];
    const rows = list.map((x) =>
      [
        x.date,
        x.employee,
        x.activity,
        x.paper_name,
        x.paper_type,
        x.quantity,
        x.waste_quantity,
        x.unit,
        x.shift,
        x.duration_minutes,
        x.order_id,
        x.notes,
      ]
        .map(q)
        .join(';'),
    );
    download(
      '\ufeff' + [head.map(q).join(';'), ...rows].join('\r\n'),
      'atm-wpisy.csv',
      'text/csv;charset=utf-8',
    );
    status('Pobrano CSV wpisów.');
  }
  async function pdf(entries, changeovers, title) {
    if (!can('export')) return status('Brak uprawnień do eksportu PDF.');
    try {
      let Pdf = window.jspdf?.jsPDF;
      if (!Pdf) {
        await new Promise((ok, no) => {
          const s = document.createElement('script');
          s.src = new URL('./vendor/jspdf-3.0.3.min.js', location.href);
          s.onload = ok;
          s.onerror = no;
          document.head.append(s);
        });
        Pdf = window.jspdf?.jsPDF;
      }
      if (!Pdf) throw Error('Nie udało się uruchomić generatora PDF.');
      const doc = new Pdf({ unit: 'mm', format: 'a4', orientation: 'landscape' });
      try {
        const r = await fetch('./vendor/bobina-font.ttf');
        if (r.ok) {
          const b = new Uint8Array(await r.arrayBuffer());
          let raw = '';
          for (const z of b) raw += String.fromCharCode(z);
          doc.addFileToVFS('atm.ttf', btoa(raw));
          doc.addFont('atm.ttf', 'Atm', 'normal');
          doc.setFont('Atm');
        }
      } catch {
        warnOptional('atm: opcjonalna operacja nie powiodła się.');
      }
      const W = 297,
        L = 12,
        U = 273,
        blue = [18, 59, 105],
        muted = [82, 99, 120];
      let y = 12;
      const text = (t, x, yy, size = 8, color = blue, bold = false) => {
        doc.setFontSize(size);
        doc.setTextColor(...color);
        doc.setFont(undefined, bold ? 'bold' : 'normal');
        doc.text(String(t ?? ''), x, yy);
      };
      doc.setFillColor(...blue);
      doc.rect(0, 0, W, 25, 'F');
      text(state.config.company || 'EMBURN MES', L, 9, 9, [255, 255, 255], true);
      text('RAPORT ROZLICZENIA PRACY · ATM', L, 19, 15, [255, 255, 255], true);
      text(
        `Zakres: ${title} · Wygenerowano: ${new Date().toLocaleString('pl-PL')}`,
        W - L,
        19,
        7,
        [226, 235, 246],
        false,
      );
      y = 33;
      const totalQ = entries.reduce((a, x) => a + number(x.quantity), 0),
        totalWaste = entries.reduce((a, x) => a + number(x.waste_quantity), 0),
        totalMin = entries.reduce((a, x) => a + number(x.duration_minutes), 0),
        kpis = [
          ['WPISY', entries.length],
          ['ILOŚĆ WYKONANA', fmt(totalQ)],
          ['ODPAD', fmt(totalWaste)],
          ['CZAS PRACY', minutes(totalMin)],
          ['PRZEZBROJENIA', changeovers.length],
          [
            'CZAS PRZEZBROJEŃ',
            minutes(changeovers.reduce((a, x) => a + number(x.duration_minutes), 0)),
          ],
        ],
        gap = 3,
        kw = (U - gap * 5) / 6;
      kpis.forEach((v, i) => {
        const x = L + i * (kw + gap);
        doc.setFillColor(235, 242, 250);
        doc.roundedRect(x, y, kw, 16, 1, 1, 'F');
        text(v[0], x + 2, y + 5, 5.5, muted, true);
        text(v[1], x + 2, y + 12, 8, blue, true);
      });
      y += 22;
      const newPage = () => {
          doc.addPage('a4', 'landscape');
          y = 14;
        },
        section = (t) => {
          if (y > 188) newPage();
          doc.setFillColor(235, 242, 250);
          doc.rect(L, y, U, 8, 'F');
          text(t, L + 3, y + 5.5, 10, blue, true);
          y += 11;
        },
        table = (heads, rows, widths) => {
          const head = () => {
            doc.setFillColor(...blue);
            doc.rect(L, y, U, 8, 'F');
            let x = L;
            heads.forEach((h, i) => {
              text(h, x + 1, y + 5.5, 6.3, [255, 255, 255], true);
              x += widths[i];
            });
            y += 8;
          };
          head();
          rows.forEach((row, i) => {
            const wrapped = row.map((v, j) => doc.splitTextToSize(String(v ?? '—'), widths[j] - 3)),
              lines = Math.max(...wrapped.map((x) => x.length), 1),
              rh = Math.max(7, lines * 3.1 + 2);
            if (y + rh > 193) {
              newPage();
              head();
            }
            doc.setFillColor(...(i % 2 ? [255, 255, 255] : [246, 249, 252]));
            doc.setDrawColor(202, 216, 233);
            doc.rect(L, y, U, rh, 'FD');
            let x = L;
            row.forEach((_, j) => {
              if (j) doc.line(x, y, x, y + rh);
              text(wrapped[j], x + 1.5, y + 3.5, 6.5, blue);
              x += widths[j];
            });
            y += rh;
          });
          y += 3;
        };
      const grouped = monthGroups(entries);
      if (!grouped.length) {
        section('BRAK WPISÓW');
        text('Brak wpisów dla wybranego zakresu.', L, y + 3, 9, muted);
        y += 9;
      }
      grouped.forEach(([month, papers]) => {
        section(`MIESIĄC: ${month}`);
        papers.forEach(([key, rows]) => {
          const [paper, type] = key.split('|');
          if (y > 175) newPage();
          text(`Papier: ${paper}   ·   Rodzaj: ${type}`, L, y + 2, 9, blue, true);
          y += 6;
          table(
            [
              'Data',
              'Pracownik',
              'Czynność',
              'Ilość wykonana',
              'Ilość odpadu',
              'Jednostka',
              'Zmiana',
              'Czas (min)',
              'Uwagi',
            ],
            rows.map((x) => [
              x.date,
              x.employee,
              x.activity,
              fmt(x.quantity),
              fmt(x.waste_quantity),
              x.unit,
              x.shift,
              fmt(x.duration_minutes),
              x.notes || '—',
            ]),
            [20, 28, 40, 26, 24, 19, 23, 22, 71],
          );
        });
      });
      section('PODSUMOWANIE WEDŁUG NAZWY PAPIERU');
      const ps = paperSummary(entries);
      table(
        ['Papier', 'Liczba wpisów', 'Ilość wykonana', 'Ilość odpadu', 'Czas pracy'],
        ps.map((x) => [
          x.name,
          String(x.count),
          `${fmt(x.q)} ${x.unit}`,
          `${fmt(x.w)} ${x.unit}`,
          minutes(x.d),
        ]),
        [72, 34, 52, 48, 67],
      );
      section('PRZEZBROJENIA MASZYNY');
      table(
        ['Data', 'Pracownik', 'Maszyna', 'Następne zlecenie', 'Czas (min)', 'Uwagi', 'Zlecenie'],
        changeovers.map((x) => [
          x.date,
          x.employee,
          x.machine,
          x.next_order,
          fmt(x.duration_minutes),
          x.notes || '—',
          x.order_id || '—',
        ]),
        [22, 34, 38, 45, 24, 78, 32],
      );
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setDrawColor(200, 214, 232);
        doc.line(L, 201, W - L, 201);
        text(state.config.footer || 'Emburn MES · Dokument wewnętrzny', L, 205, 6.5, muted);
        doc.setFontSize(6.5);
        doc.setTextColor(...muted);
        doc.text(`Strona ${i} / ${pages}`, W - L, 205, { align: 'right' });
      }
      doc.save(`raport_atm_${today()}.pdf`);
      status('Pobrano rozbudowany raport PDF.');
    } catch (err) {
      status(err.message || 'Nie udało się wygenerować raportu PDF.');
    }
  }
  let dirty = false,
    refreshing = false;
  const controller = new AbortController();
  root.addEventListener(
    'input',
    () => {
      dirty = true;
    },
    { signal: controller.signal },
  );
  root.addEventListener(
    'change',
    () => {
      dirty = true;
    },
    { signal: controller.signal },
  );
  const timer = setInterval(async () => {
    if (!root.isConnected || !location.hash.includes('/modul/atm')) {
      clearInterval(timer);
      controller.abort();
      return;
    }
    if (
      document.hidden ||
      saving ||
      refreshing ||
      dirty ||
      (root.contains(document.activeElement) &&
        document.activeElement?.matches('input,select,textarea'))
    )
      return;
    refreshing = true;
    const previous = saved;
    try {
      await load();
      refreshRecovered(root);
      if (JSON.stringify(previous) !== JSON.stringify(saved)) render();
    } catch {
      refreshFailed(root, 'ATM');
    } finally {
      refreshing = false;
    }
  }, 30000);
  window.addEventListener(
    'hashchange',
    () => {
      clearInterval(timer);
      controller.abort();
    },
    { once: true, signal: controller.signal },
  );
  render();
}
