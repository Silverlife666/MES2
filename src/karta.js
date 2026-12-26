import { warnOptional } from './error-feedback.js?v=mes2-43';
import { sharedSession } from './shared-session.js?v=mes2-43';
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=mes2-43';
// Karta pracy 2.0 — zintegrowany moduł demonstracyjny, zapis wyłącznie lokalny.

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const uid = () =>
  globalThis.crypto?.randomUUID?.() || `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const fmt = (n) => (Number(n) || 0).toLocaleString('pl-PL', { maximumFractionDigits: 2 });
const fmtH = (m) => ((Number(m) || 0) / 60).toFixed(2).replace('.', ',');
const defaults = {
  entries: [],
  log: [],
  config: {
    company: '',
    footer: '',
    idleMin: 30,
    defaultShift: '1',
    employees: ['Adrian', 'Klaudia', 'Jola', 'Bożena', 'Oliwia', 'Kamila', 'Paulina'],
    shifts: [
      { id: '1', name: 'I zmiana', from: '06:00', to: '14:00' },
      { id: '2', name: 'II zmiana', from: '14:00', to: '22:00' },
      { id: '3', name: 'III zmiana', from: '22:00', to: '06:00' },
    ],
    units: [
      { name: 'szt', factor: '1' },
      { name: 'display', factor: '' },
      { name: 'karton', factor: '' },
      { name: 'taca', factor: '' },
      { name: 'paleta', factor: '' },
    ],
    types: [
      { name: 'Pakowanie – inny towar', unit: 'karton' },
      { name: 'Bletki do tac', unit: 'taca' },
      { name: 'Foliarka – zgrzewanie', unit: 'karton' },
      { name: 'Przezbrojenie', unit: 'szt', noQty: true },
      { name: 'Przestój', unit: 'szt', noQty: true, down: true },
    ],
    stations: ['Zgrzewarka', 'Filciarka', 'Stół pakowania'],
    teamRoles: ['Podawanie', 'Zgrzewanie', 'Pakowanie', 'Rozcinanie'],
    downReasons: [
      'Awaria maszyny',
      'Brak materiału',
      'Czekanie na zlecenie',
      'Brak ludzi',
      'Czyszczenie / porządki',
      'Brak narzędzi',
      'Inne',
    ],
    scrapReasons: [],
  },
};
const dateLabel = (s) => {
  if (!s) return '—';
  const [y, m, d] = s.split('-');
  return `${d}.${m}.${y}`;
};
const mins = (a, b, br = 0) => {
  if (!a || !b) return null;
  const p = (x) => {
    const [h, m] = x.split(':').map(Number);
    return h * 60 + m;
  };
  let n = p(b) - p(a);
  if (n < 0) n += 1440;
  return Math.max(0, n - (Number(br) || 0));
};
const weekDays = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'],
  monthNames = [
    'Styczeń',
    'Luty',
    'Marzec',
    'Kwiecień',
    'Maj',
    'Czerwiec',
    'Lipiec',
    'Sierpień',
    'Wrzesień',
    'Październik',
    'Listopad',
    'Grudzień',
  ];

export async function mountKarta(root) {
  let state,
    tab = 'card',
    operator = sharedSession.member?.email || '',
    day = today(),
    calendar = { mode: 'month', month: today().slice(0, 7), shift: '', operator: '', type: '' },
    range = { from: today().slice(0, 8) + '01', to: today(), shift: '', operator: '', type: '' },
    draftOpen = true,
    editingId = '';
  let saved,
    saving = false,
    planned = [],
    plannedDraft = null;
  root.innerHTML = '<section class="panel">Wczytywanie Karty pracy ze wspólnej bazy…</section>';
  async function load() {
    const snap = await sharedSession.client.request('rpc/mes2_card_snapshot', {
      method: 'POST',
      body: {},
    });
    state = {
      ...structuredClone(defaults),
      entries: snap.entries || [],
      log: snap.log || [],
      config: { ...structuredClone(defaults.config), ...snap.config },
    };
    delete state.config.permissions;
    saved = structuredClone(state);
    try {
      planned = await sharedSession.client.request('rpc/mes2_planned_cards', {
        method: 'POST',
        body: {},
      });
    } catch {
      planned = [];
    }
  }
  try {
    await load();
  } catch (e) {
    root.innerHTML = '<section class="panel" role="alert">' + esc(e.message) + '</section>';
    return;
  }
  const keys = {
    add: 'karta.entry.add',
    editAll: 'karta.entry.edit',
    summary: 'karta.summary.view',
    export: 'karta.export.pdf',
    log: 'karta.log.view',
    config: 'karta.config.manage',
  };
  const can = (k) => sharedSession.permissions.has(keys[k]);
  const say = (t) => {
    const el = root.querySelector('#card-status');
    if (el) el.textContent = t;
  };
  function save(action) {
    if (saving) {
      say('Poczekaj na zapis.');
      return false;
    }
    const changes = [],
      before = saved,
      old = new Map(before.entries.map((e) => [e.id, e]));
    for (const entry of state.entries) {
      const prior = old.get(entry.id);
      if (!prior)
        changes.push({ op: action.startsWith('Zaimportowano') ? 'import' : 'insert', data: entry });
      else if (JSON.stringify(prior) !== JSON.stringify(entry))
        changes.push({ op: 'update', data: entry });
    }
    for (const entry of before.entries)
      if (!state.entries.some((e) => e.id === entry.id))
        changes.push({ op: 'delete', data: { id: entry.id } });
    if (JSON.stringify(state.config) !== JSON.stringify(before.config))
      changes.push({ op: 'config', data: state.config });
    if (!changes.length) return false;
    saving = true;
    root.inert = true;
    void (async () => {
      try {
        await sharedSession.client.request('rpc/mes2_card_apply', {
          method: 'POST',
          body: { p_changes: changes },
        });
        await load();
        render();
        say('');
      } catch (e) {
        try {
          await load();
        } catch {
          state = structuredClone(before);
        }
        render();
        say('Nie udało się potwierdzić zapisu. ' + e.message);
      } finally {
        saving = false;
        dirty = false;
        root.inert = false;
      }
    })();
    return true;
  }
  const shifts = () => state.config.shifts || [],
    employees = () => [
      ...new Set(
        [
          sharedSession.member?.email,
          ...(state.config.employees || []),
          ...state.entries.map((e) => e.userName),
        ].filter(Boolean),
      ),
    ],
    typeDef = (n) => (state.config.types || []).find((x) => x.name === n) || {},
    entryName = (e) => `${dateLabel(e.date)} · ${e.type} · ${fmtH(e.minutes)} h`;
  const entryMinutes = (e) =>
    (Number(e.minutes) || 0) + (e.team || []).reduce((a, p) => a + (Number(p.minutes) || 0), 0);
  const asPerson = (e, name) =>
    e.userName === name
      ? { ...e, team: [] }
      : (e.team || []).some((x) => x.userName === name)
        ? {
            ...e,
            userName: name,
            role: (e.team || []).find((x) => x.userName === name)?.role || '',
            minutes: Number((e.team || []).find((x) => x.userName === name)?.minutes) || 0,
            lines: [],
            scrap: null,
            team: [],
            isShared: true,
          }
        : null;
  const visibleEntries = () => state.entries.map((e) => asPerson(e, operator)).filter(Boolean);
  const options = (xs, v) =>
    xs
      .map((x) => {
        const value = typeof x === 'string' ? x : (x.id ?? x.name),
          label = typeof x === 'string' ? x : x.name;
        return `<option value="${esc(value)}" ${String(value) === String(v) ? 'selected' : ''}>${esc(label)}</option>`;
      })
      .join('');
  const quantity = (e) =>
    (e.lines || [])
      .filter((l) => Number(l.q))
      .map((l) => `${fmt(l.q)} ${l.u}`)
      .join(' · ') || '—';
  const factorFor = (l) =>
    Number(l.f) || Number(state.config.units.find((x) => x.name === l.u)?.factor) || 0;
  const summary = (list) => {
    const units = {},
      scrap = {};
    let minutes = 0,
      base = 0,
      baseOk = true;
    for (const e of list) {
      minutes += entryMinutes(e);
      for (const l of e.lines || []) {
        const q = Number(l.q) || 0;
        units[l.u] = (units[l.u] || 0) + q;
        if (q) {
          const f = factorFor(l);
          if (f > 0) base += q * f;
          else baseOk = false;
        }
      }
      if (e.scrap?.q) scrap[e.scrap.u] = (scrap[e.scrap.u] || 0) + (Number(e.scrap.q) || 0);
    }
    return { count: list.length, minutes, units, scrap, base, baseOk };
  };
  function tabs() {
    const all = [
      ['card', 'Moja karta', 'add'],
      ['calendar', 'Podsumowanie', 'summary'],
      ['stats', 'Statystyki szczegółowe', 'summary'],
      ['log', 'Dziennik', 'log'],
      ['config', 'Konfiguracja', 'config'],
    ];
    return all.filter((x) => can(x[2]));
  }
  function header() {
    const rows = visibleEntries(),
      people = new Set(rows.flatMap((e) => [e.userName, ...(e.team || []).map((x) => x.userName)]));
    return (
      moduleHeading(
        'Karta pracy',
        null,
        'Rejestruj pracę własną i zespołową, przestoje oraz ilości.',
      ) +
      `<section class="panel card-module-head"><div class="card-kpis">${[
        ['Pozycje', rows.length],
        ['Godziny', fmtH(rows.reduce((a, e) => a + entryMinutes(e), 0))],
        ['Osoby', people.size],
      ]
        .map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`)
        .join('')}</div></section><nav class="card-tabs">${tabs()
        .map(
          ([k, n]) =>
            `<button class="${tab === k ? 'active' : ''}" data-card-tab="${k}">${n}</button>`,
        )
        .join('')}</nav>`
    );
  }
  function render() {
    if (!tabs().length) {
      root.innerHTML = '<section class="panel">Brak uprawnień do widoków Karty pracy.</section>';
      return;
    }
    if (!tabs().some((x) => x[0] === tab)) tab = tabs()[0]?.[0] || 'card';
    root.innerHTML =
      header() +
      `<div class="card-content">${tab === 'card' ? cardMarkup() : tab === 'calendar' ? calendarMarkup() : tab === 'stats' ? statsMarkup() : tab === 'log' ? logMarkup() : configMarkup()}</div><p id="card-status" class="packing-status" aria-live="polite"></p>`;
    root.querySelectorAll('.card-content .packing-table-wrap table').forEach((table) => {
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
  function plannedMarkup() {
    return planned.length && can('add')
      ? '<section class="panel"><h2>Plany z zamówień</h2>' +
          planned
            .map(
              (p, i) =>
                '<p><b>' +
                esc(p.number) +
                '</b> ' +
                (p.items || [])
                  .map(
                    (x, j) =>
                      '<button type="button" class="button button-secondary" data-plan-index="' +
                      i +
                      '" data-item-index="' +
                      j +
                      '">' +
                      esc(x.product_name || 'Pozycja ' + (j + 1)) +
                      '</button>',
                  )
                  .join(' ') +
                '</p>',
            )
            .join('') +
          '</section>'
      : '';
  }
  function cardMarkup() {
    const dayRows = visibleEntries()
      .filter((e) => e.date === day)
      .sort((a, b) => (a.from || '').localeCompare(b.from || ''));
    const s = summary(dayRows);
    return `<section class="panel"><div class="card-toolbar"><label>Data<input id="card-day" type="date" value="${day}"></label><label>Operator<select id="card-day-operator" ${can('editAll') ? '' : 'disabled'}>${options(employees(), operator)}</select></label><button data-card-action="today">Dziś</button><button class="button" data-card-action="new">＋ Dodaj pozycję</button>${can('export') ? '<button data-card-action="pdf-day">▤ PDF karty</button>' : ''}</div><div class="card-day-summary"><b>${dateLabel(day)}</b><span>${dayRows.length} pozycji</span><span>${fmtH(s.minutes)} godz. (osobogodz.)</span><span>${
      Object.entries(s.units)
        .map(([k, v]) => `${fmt(v)} ${k}`)
        .join(' · ') || 'Brak ilości'
    }</span></div>${dayRows.length ? entryTable(dayRows, true) : '<p class="panel-note">Brak pozycji w tym dniu.</p>'}<p class="panel-note">„Godz.” uwzględnia każdą osobę z zespołu (osobogodziny). Ilości we wspólnej pozycji są liczone jeden raz.</p></section>${plannedMarkup()}${draftOpen ? formMarkup(state.entries.find((x) => x.id === editingId) || null) : ''}`;
  }
  function formMarkup(edit = null) {
    const d = edit || plannedDraft || {},
      cfg = state.config,
      t = typeDef(d.type || cfg.types[0]?.name),
      team = d.team || [],
      lines = d.lines?.length
        ? d.lines
        : [{ q: '', u: t.unit || cfg.units[0]?.name || 'szt', f: '' }];
    return `<section class="panel card-form-panel"><div class="online-section-head"><div><span class="eyebrow">REJESTR PRACY</span><h2>${edit ? 'Edytuj pozycję' : 'Nowa pozycja'} · ${esc(operator)}</h2><p>Wpisz czas pracy lub godziny od–do; formularz obliczy czas z uwzględnieniem przerwy.</p></div><button data-card-action="close-form">Zamknij</button></div><form id="card-entry-form" data-edit="${esc(d.id || '')}"><div class="card-form-grid"><label>Data<input name="date" type="date" value="${esc(d.date || day)}" required></label><label>Zmiana<select name="shift">${options(cfg.shifts, d.shift || cfg.defaultShift)}</select></label><label>Typ pracy<select name="type">${options(cfg.types, d.type || cfg.types[0]?.name)}</select></label><label>Zlecenie / towar<input name="order" value="${esc(d.order || '')}"></label><label>Stanowisko<input name="station" list="card-stations" value="${esc(d.station || '')}"><datalist id="card-stations">${cfg.stations.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></label><label>Twoja rola<input name="role" list="card-roles" value="${esc(d.role || '')}"><datalist id="card-roles">${cfg.teamRoles.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></label><label>Od<input name="from" type="time" value="${esc(d.from || '')}"></label><label>Do<input name="to" type="time" value="${esc(d.to || '')}"></label><label>Przerwa [min]<input name="breakMin" type="number" min="0" value="${Number(d.breakMin) || 0}"></label><label>Czas pracy [min]<input name="minutes" type="number" min="0" value="${Number(d.minutes) || ''}" placeholder="Oblicz z godzin albo wpisz ręcznie"></label><fieldset class="card-team"><legend>Zespół</legend><p class="panel-note">Pozostałe osoby pracujące przy tej pozycji. Czas można zmienić osobno.</p>${team.map((m, i) => `<div class="card-team-row"><select name="teamName">${options(cfg.employees, m.userName)}</select><input name="teamRole" placeholder="Rola" list="card-roles" value="${esc(m.role || '')}"><input name="teamMinutes" type="number" min="0" placeholder="Czas [min]" value="${Number(m.minutes) || ''}"><button type="button" data-card-action="remove-team">Usuń</button></div>`).join('')}<button type="button" data-card-action="add-team">＋ Osoba</button></fieldset><fieldset class="card-quantities"><legend>Ilości wykonane</legend>${lines.map((l, i) => `<div class="card-line-row"><label>Ilość<input name="lineQ" type="number" min="0" step="0.01" value="${esc(l.q)}"></label><label>Jednostka<select name="lineU">${options(cfg.units, l.u)}</select></label><label>Przelicznik na bazową<input name="lineF" type="number" min="0" step="0.01" placeholder="opcjonalnie" value="${esc(l.f)}"></label><button type="button" data-card-action="remove-line" ${lines.length === 1 ? 'disabled' : ''}>Usuń</button></div>`).join('')}<button type="button" data-card-action="add-line">＋ Kolejna jednostka</button></fieldset><label>Braki<input name="scrapQ" type="number" min="0" step="0.01" value="${esc(d.scrap?.q || '')}"></label><label>Braki – jednostka<select name="scrapU">${options(cfg.units, d.scrap?.u || cfg.units[0]?.name)}</select></label><label>Przyczyna braków<input name="scrapReason" list="card-scrap-reasons" value="${esc(d.scrap?.r || '')}"><datalist id="card-scrap-reasons">${cfg.scrapReasons.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></label><label>Przyczyna przestoju<select name="downReason"><option value="">— nie dotyczy —</option>${options(cfg.downReasons, d.downReason)}</select></label><label class="card-form-wide">Uwagi<textarea name="notes" rows="3">${esc(d.notes || '')}</textarea></label></div><div class="card-form-actions"><button class="button">Zapisz pozycję</button><button type="button" data-card-action="close-form">Anuluj</button></div></form></section>`;
  }
  function entryTable(rows, actions = false) {
    return `<div class="packing-table-wrap"><table><thead><tr><th>Data</th><th>Zmiana</th><th>Typ pracy</th><th>Zlecenie / towar</th><th>Stanowisko</th><th>Czas</th><th>Godz.</th><th>Ilości</th><th>Braki</th><th>Zespół</th><th>Uwagi</th>${actions ? '<th></th>' : ''}</tr></thead><tbody>${rows.map((e) => `<tr><td>${dateLabel(e.date)}</td><td>${esc((state.config.shifts.find((s) => s.id === e.shift) || {}).name || e.shift)}</td><td>${esc(e.type)}${e.downReason ? ` · ${esc(e.downReason)}` : ''}</td><td>${esc(e.order)}</td><td>${esc(e.station)}</td><td>${esc(e.from && e.to ? `${e.from}–${e.to}` : '—')}</td><td>${fmtH(entryMinutes(e))}</td><td>${esc(quantity(e))}</td><td>${e.scrap?.q ? `${fmt(e.scrap.q)} ${esc(e.scrap.u)} ${esc(e.scrap.r || '')}` : '—'}</td><td>${esc([e.userName, ...(e.team || []).map((p) => p.userName + (p.role ? ` (${p.role})` : ''))].join(', '))}${e.isShared ? ' · wspólna pozycja' : ''}</td><td>${esc(e.notes)}</td>${actions ? `<td class="card-actions">${can('editAll') || (!e.isShared && e.userName === operator) ? `<button data-card-action="edit" data-id="${esc(e.id)}">Edytuj</button><button data-card-action="delete" data-id="${esc(e.id)}">Usuń</button>` : '—'}</td>` : ''}</tr>`).join('') || '<tr><td colspan="12">Brak pozycji.</td></tr>'}</tbody></table></div>`;
  }
  function filtersMarkup(obj, prefix, withType = true) {
    return `<div class="card-filters"><label>Od<input type="date" data-filter="${prefix}:from" value="${obj.from || ''}"></label><label>Do<input type="date" data-filter="${prefix}:to" value="${obj.to || ''}"></label><label>Zmiana<select data-filter="${prefix}:shift"><option value="">wszystkie</option>${options(state.config.shifts, obj.shift)}</select></label><label>Operator<select data-filter="${prefix}:operator"><option value="">wszyscy</option>${options([...new Set(state.entries.flatMap((e) => [e.userName, ...(e.team || []).map((x) => x.userName)]).filter(Boolean))], obj.operator)}</select></label>${withType ? `<label>Typ pracy<select data-filter="${prefix}:type"><option value="">wszystkie</option>${options([...new Set(state.entries.map((e) => e.type).filter(Boolean))], obj.type)}</select></label>` : ''}</div>`;
  }
  function filtered(obj) {
    const list = state.entries.filter(
      (e) =>
        (!obj.from || e.date >= obj.from) &&
        (!obj.to || e.date <= obj.to) &&
        (!obj.shift || e.shift === obj.shift) &&
        (!obj.type || e.type === obj.type) &&
        (!obj.operator ||
          e.userName === obj.operator ||
          (e.team || []).some((x) => x.userName === obj.operator)),
    );
    return obj.operator ? list.map((e) => asPerson(e, obj.operator)).filter(Boolean) : list;
  }
  function calendarPeriod() {
    if (calendar.mode === 'day') return { ...calendar, from: day, to: day };
    if (calendar.mode === 'week') {
      const d = new Date(`${day}T12:00:00`),
        dow = (d.getDay() + 6) % 7,
        a = new Date(d);
      a.setDate(d.getDate() - dow);
      const z = new Date(a);
      z.setDate(a.getDate() + 6);
      const iso = (x) =>
        `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
      return { ...calendar, from: iso(a), to: iso(z) };
    }
    const [y, m] = calendar.month.split('-').map(Number),
      last = new Date(y, m, 0).getDate();
    return {
      ...calendar,
      from: `${calendar.month}-01`,
      to: `${calendar.month}-${String(last).padStart(2, '0')}`,
    };
  }
  function calendarMarkup() {
    const [y, m] = calendar.month.split('-').map(Number),
      first = new Date(y, m - 1, 1),
      offset = (first.getDay() + 6) % 7,
      days = new Date(y, m, 0).getDate(),
      items = filtered({ shift: calendar.shift, operator: calendar.operator, type: calendar.type }),
      by = {};
    items.forEach((e) => (by[e.date] ??= []).push(e));
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push('');
    for (let n = 1; n <= days; n++) {
      const d = `${calendar.month}-${String(n).padStart(2, '0')}`,
        s = summary(by[d] || []);
      cells.push(
        `<button class="card-calendar-day ${d === day ? 'selected' : ''} ${s.count ? 'has-data' : ''}" data-calendar-day="${d}"><b>${n}</b>${s.count ? `<small>${s.count} poz. · ${fmtH(s.minutes)} h</small>` : ''}</button>`,
      );
    }
    const chosen = by[day] || [],
      period = calendarPeriod(),
      periodRows = items.filter((e) => e.date >= period.from && e.date <= period.to),
      [py, pm] = period.from.split('-').map(Number),
      periodTitle =
        calendar.mode === 'day'
          ? `${dateLabel(day)} · dzień`
          : calendar.mode === 'week'
            ? `Tydzień · ${dateLabel(period.from)}–${dateLabel(period.to)}`
            : `${monthNames[pm - 1]} ${py}`;
    return `<section class="panel"><div class="card-calendar-toolbar"><div class="card-segment">${['day', 'week', 'month'].map((v, i) => `<button data-calendar-mode="${v}" class="${calendar.mode === v ? 'active' : ''}">${['Dzień', 'Tydzień', 'Miesiąc'][i]}</button>`).join('')}</div><button data-card-action="month-prev">‹</button><h2>${periodTitle}</h2><button data-card-action="month-next">›</button><button data-card-action="today">Dziś</button><button data-card-action="pdf-period">▤ PDF okresu</button></div>${filtersMarkup(calendar, 'cal')}<div class="card-calendar">${weekDays.map((x) => `<b>${x}</b>`).join('')}${cells.join('')}</div><div class="card-selected-day"><h2>${dateLabel(day)} · ${new Intl.DateTimeFormat('pl-PL', { weekday: 'long' }).format(new Date(`${day}T12:00:00`))}</h2>${chosen.length ? entryTable(chosen, can('editAll')) : '<p>Brak wpisów w tym dniu.</p>'}</div>${calendar.mode === 'week' ? `<div class="card-selected-day"><h2>Pozycje z wybranego tygodnia</h2>${periodRows.length ? entryTable(periodRows, can('editAll')) : '<p>Brak wpisów w tym tygodniu.</p>'}</div>` : ''}</section>`;
  }
  function aggregateBy(list, key) {
    const groups = new Map();
    for (const e of list) {
      const k = key(e) || '—',
        g = groups.get(k) || {
          key: k,
          count: 0,
          minutes: 0,
          units: {},
          scrap: {},
          base: 0,
          baseOk: true,
        };
      g.count++;
      g.minutes += entryMinutes(e);
      for (const l of e.lines || []) {
        const q = Number(l.q) || 0;
        g.units[l.u] = (g.units[l.u] || 0) + q;
        if (q) {
          const f = factorFor(l);
          if (f > 0) g.base += q * f;
          else g.baseOk = false;
        }
      }
      if (e.scrap?.q) g.scrap[e.scrap.u] = (g.scrap[e.scrap.u] || 0) + (Number(e.scrap.q) || 0);
      groups.set(k, g);
    }
    return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key, 'pl'));
  }
  function statsMarkup() {
    const list = filtered(range),
      tot = summary(list),
      peopleRows = list.flatMap((e) => [
        { ...e, team: [] },
        ...(e.team || []).map((m) => ({
          ...e,
          userName: m.userName,
          minutes: Number(m.minutes) || 0,
          lines: [],
          scrap: null,
          team: [],
        })),
      ]),
      group = (title, label, key, source = list) => {
        const rows = aggregateBy(source, key);
        return `<section class="panel"><h3>${title}</h3>${
          rows.length
            ? `<div class="packing-table-wrap"><table><thead><tr><th>${label}</th><th>Pozycji</th><th>Godz. (osobo)</th><th>Ilości</th><th>Braki</th></tr></thead><tbody>${rows
                .map(
                  (g) =>
                    `<tr><td>${esc(g.key)}</td><td>${g.count}</td><td>${fmtH(g.minutes)}</td><td>${esc(
                      Object.entries(g.units)
                        .map(([u, q]) => `${fmt(q)} ${u}`)
                        .join(' · ') || '—',
                    )}</td><td>${esc(
                      Object.entries(g.scrap)
                        .map(([u, q]) => `${fmt(q)} ${u}`)
                        .join(' · ') || '—',
                    )}</td></tr>`,
                )
                .join('')}</tbody></table></div>`
            : '<p class="panel-note">Brak danych.</p>'
        }</section>`;
      };
    const down = list.filter((e) => e.downReason || typeDef(e.type).down),
      byReason = aggregateBy(down, (e) => e.downReason || '(bez przyczyny)'),
      statTotals = `<div class="card-kpis card-stat-kpis">${[
        ['Pozycje', tot.count],
        ['Godz. (osobo)', fmtH(tot.minutes)],
        [
          'Czas hh:mm',
          `${Math.floor(tot.minutes / 60)}:${String(tot.minutes % 60).padStart(2, '0')}`,
        ],
        [
          'Wykonane',
          Object.entries(tot.units)
            .map(([u, q]) => `${fmt(q)} ${u}`)
            .join(' · ') || '—',
        ],
        [
          'Braki',
          Object.entries(tot.scrap)
            .map(([u, q]) => `${fmt(q)} ${u}`)
            .join(' · ') || '—',
        ],
        [
          'Osoby',
          new Set(list.flatMap((e) => [e.userName, ...(e.team || []).map((x) => x.userName)])).size,
        ],
      ]
        .map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`)
        .join('')}</div>`;
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">ANALIZA CZASU I WYKONANIA</span><h2>Statystyki szczegółowe</h2></div><button class="button" data-card-action="pdf-stats">▤ PDF zbiorczy</button></div>${filtersMarkup(range, 'stats')}${statTotals}</section>${group('Według operatorów', 'Operator', (e) => e.userName, peopleRows)}${group('Według typu pracy', 'Typ pracy', (e) => e.type)}${group('Według dnia', 'Data', (e) => e.date)}${group('Według zlecenia / towaru', 'Zlecenie', (e) => e.order)}${group('Według stanowiska', 'Stanowisko', (e) => e.station)}<section class="panel"><h3>Przestoje – przyczyny</h3>${down.length ? `<div class="packing-table-wrap"><table><thead><tr><th>Przyczyna</th><th>Pozycji</th><th>Godz. (osobo)</th><th>Udział</th></tr></thead><tbody>${byReason.map((g) => `<tr><td>${esc(g.key)}</td><td>${g.count}</td><td>${fmtH(g.minutes)}</td><td>${tot.minutes ? Math.round((g.minutes / tot.minutes) * 100) : 0}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="panel-note">Brak przestojów w wybranym okresie.</p>'}</section><section class="panel"><h3>Szczegóły pozycji</h3>${entryTable(list)}</section>`;
  }
  function logMarkup() {
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">HISTORIA OPERACJI</span><h2>Dziennik zmian</h2><p>Zapisuje dodawanie, edycję i usuwanie pozycji oraz zmiany konfiguracji.</p></div><label>Szukaj<input id="card-log-search" placeholder="Osoba, typ, szczegóły…"></label></div><div id="card-log-table">${logTable(state.log)}</div></section>`;
  }
  function logTable(rows) {
    return `<div class="packing-table-wrap"><table><thead><tr><th>Czas</th><th>Kto</th><th>Akcja</th><th>Opis</th><th></th></tr></thead><tbody>${rows.map((x) => `<tr><td>${new Date(x.ts).toLocaleString('pl-PL')}</td><td>${esc(x.user)}</td><td>${esc(x.action)}</td><td>${esc(x.entry?.date ? entryName(x.entry) : '')}</td><td>${x.action === 'Usunięto pozycję' && x.entry ? `<button data-card-action="restore" data-id="${esc(x.id)}">Przywróć</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5">Brak zmian.</td></tr>'}</tbody></table></div>`;
  }
  function configMarkup() {
    const c = state.config;
    return `<section class="panel"><div class="online-section-head"><div><span class="eyebrow">USTAWIENIA MODUŁU</span><h2>Konfiguracja Karty pracy</h2><p>Ustawienia wspólne w bazie firmowej. Uprawnienia są zarządzane centralnie w Administracji.</p>${sharedSession.member?.role === 'admin' ? '<a class="button button-secondary" href="#/administracja">Otwórz Administrację</a>' : ''}</div></div><form id="card-config-form"><div class="card-form-grid"><label>Firma w PDF<input name="company" value="${esc(c.company)}"></label><label>Stopka PDF<input name="footer" value="${esc(c.footer)}"></label><label>Wylogowanie po bezczynności [min]<input name="idleMin" type="number" min="0" value="${Number(c.idleMin) || 0}"></label><label>Domyślna zmiana<select name="defaultShift">${options(c.shifts, c.defaultShift)}</select></label><label class="card-form-wide">Pracownicy (po przecinku)<textarea name="employees">${esc(c.employees.join(', '))}</textarea></label><label>Typy pracy (po przecinku)<textarea name="types">${esc(c.types.map((x) => x.name).join(', '))}</textarea></label><label>Jednostki (po przecinku)<textarea name="units">${esc(c.units.map((x) => x.name).join(', '))}</textarea></label><label>Stanowiska (po przecinku)<textarea name="stations">${esc(c.stations.join(', '))}</textarea></label><label>Role zespołu (po przecinku)<textarea name="teamRoles">${esc(c.teamRoles.join(', '))}</textarea></label><label>Przyczyny przestojów<textarea name="downReasons">${esc(c.downReasons.join(', '))}</textarea></label><label>Przyczyny braków<textarea name="scrapReasons">${esc(c.scrapReasons.join(', '))}</textarea></label></div><div class="card-form-actions"><button class="button">Zapisz konfigurację</button><button type="button" data-card-action="import-local">Importuj dane tej przeglądarki</button><button type="button" data-card-action="export-json">Eksport kopii JSON</button><label class="button button-secondary">Importuj kopię JSON<input type="file" id="card-import" accept="application/json" hidden></label></div></form></section>`;
  }
  function bind() {
    root.querySelectorAll('[data-plan-index]').forEach(
      (b) =>
        (b.onclick = () => {
          const p = planned[Number(b.dataset.planIndex)],
            i = p.items[Number(b.dataset.itemIndex)];
          plannedDraft = {
            order: p.number + ' · ' + (i.product_name || ''),
            notes: 'Plan: ' + (i.production_planned || 0) + ' szt. · LOT ' + (i.lot_number || '—'),
          };
          editingId = '';
          draftOpen = true;
          render();
          root.querySelector('#card-entry-form')?.scrollIntoView({ block: 'start' });
        }),
    );
    root.querySelector('#card-operator')?.addEventListener('change', (e) => {
      operator = e.target.value;
      render();
    });
    root.querySelectorAll('[data-card-tab]').forEach(
      (b) =>
        (b.onclick = () => {
          tab = b.dataset.cardTab;
          render();
        }),
    );
    root.querySelector('#card-day')?.addEventListener('change', (e) => {
      day = e.target.value || today();
      render();
    });
    root.querySelector('#card-day-operator')?.addEventListener('change', (e) => {
      operator = e.target.value;
      render();
    });
    root.querySelectorAll('[data-filter]').forEach((el) =>
      el.addEventListener('change', () => {
        const [which, key] = el.dataset.filter.split(':'),
          obj = which === 'cal' ? calendar : range;
        obj[key] = el.value;
        render();
      }),
    );
    root.querySelector('#card-log-search')?.addEventListener('input', (e) => {
      const q = e.target.value.toLocaleLowerCase('pl');
      root.querySelector('#card-log-table').innerHTML = logTable(
        state.log.filter((x) =>
          `${x.user} ${x.action} ${x.entry ? entryName(x.entry) : ''}`
            .toLocaleLowerCase('pl')
            .includes(q),
        ),
      );
    });
    root.querySelector('#card-entry-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget),
        a = Object.fromEntries(f.entries()),
        q = [...e.currentTarget.querySelectorAll('[name="lineQ"]')],
        u = [...e.currentTarget.querySelectorAll('[name="lineU"]')],
        factor = [...e.currentTarget.querySelectorAll('[name="lineF"]')],
        names = [...e.currentTarget.querySelectorAll('[name="teamName"]')],
        roles = [...e.currentTarget.querySelectorAll('[name="teamRole"]')],
        teamMins = [...e.currentTarget.querySelectorAll('[name="teamMinutes"]')];
      let work = mins(a.from, a.to, a.breakMin);
      if (work === null) work = Number(a.minutes);
      if (!Number.isFinite(work) || work < 0) {
        say('Wpisz godziny od–do albo czas pracy w minutach.');
        return;
      }
      const lines = q
          .map((x, i) => ({
            q: Number(x.value) || 0,
            u: u[i].value,
            f: Number(factor[i].value) || 0,
          }))
          .filter((x) => x.q > 0),
        team = names
          .map((x, i) => ({
            userName: x.value,
            role: roles[i].value,
            minutes: Number(teamMins[i].value) || work,
          }))
          .filter((x) => x.userName && x.userName !== operator);
      if (new Set(team.map((x) => x.userName)).size !== team.length) {
        say('Ta sama osoba nie może być dodana do zespołu dwa razy.');
        return;
      }
      if (typeDef(a.type).down && !a.downReason) {
        say('Wybierz przyczynę przestoju.');
        return;
      }
      const entry = {
        id: e.currentTarget.dataset.edit || uid(),
        date: a.date,
        shift: a.shift,
        type: a.type,
        order: a.order.trim(),
        station: a.station.trim(),
        role: a.role.trim(),
        from: a.from,
        to: a.to,
        breakMin: Number(a.breakMin) || 0,
        minutes: work,
        lines: typeDef(a.type).noQty ? [] : lines,
        scrap:
          Number(a.scrapQ) > 0
            ? { q: Number(a.scrapQ), u: a.scrapU, r: a.scrapReason.trim() }
            : null,
        downReason: a.downReason || '',
        notes: a.notes.trim(),
        userName: e.currentTarget.dataset.edit ? operator : sharedSession.member?.email || operator,
        team,
        created: Date.now(),
        updated: Date.now(),
      };
      if (!entry.lines.length && !typeDef(a.type).noQty) {
        say('Dodaj ilość wykonaną lub wybierz typ pracy bez ilości.');
        return;
      }
      if (e.currentTarget.dataset.edit) {
        const i = state.entries.findIndex((x) => x.id === entry.id);
        if (i < 0) return;
        const old = state.entries[i];
        if (!can('editAll') && old.userName !== operator)
          return say('Brak uprawnień do edycji tej pozycji.');
        state.entries[i] = entry;
        draftOpen = false;
        if (!save('Zmieniono pozycję', entry)) return;
      } else {
        state.entries.push(entry);
        draftOpen = false;
        if (!save('Dodano pozycję', entry)) return;
      }
      plannedDraft = null;
      day = entry.date;
      operator = entry.userName;
      render();
    });
    root.querySelector('#card-config-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!can('config')) return say('Brak uprawnień do konfiguracji.');
      const f = new FormData(e.currentTarget),
        split = (k) =>
          String(f.get(k) || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        old = state.config;
      const next = {
        ...old,
        company: String(f.get('company')),
        footer: String(f.get('footer')),
        idleMin: Number(f.get('idleMin')) || 0,
        defaultShift: String(f.get('defaultShift')),
        employees: split('employees'),
        types: split('types').map((name) => ({
          name,
          unit: old.units[0]?.name || 'szt',
          noQty: ['Przezbrojenie', 'Przestój'].includes(name),
          down: name === 'Przestój',
        })),
        units: split('units').map(
          (name) => old.units.find((x) => x.name === name) || { name, factor: '' },
        ),
        stations: split('stations'),
        teamRoles: split('teamRoles'),
        downReasons: split('downReasons'),
        scrapReasons: split('scrapReasons'),
      };
      if (!next.employees.length || !next.types.length || !next.units.length) {
        say('Dodaj co najmniej jednego pracownika, typ i jednostkę.');
        return;
      }
      state.config = next;
      if (!save('Zmieniono konfigurację')) return;
      operator = next.employees.includes(operator) ? operator : next.employees[0];
      render();
      say('Zapisano konfigurację.');
    });
    root.querySelector('#card-import')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const p = JSON.parse(await file.text()),
          d = p.data || p;
        if (p.format !== 'system-produkcji/karta' && !Array.isArray(d.entries))
          throw Error('To nie jest kopia Karty pracy 1.0.');
        const cfg = d.settings?.cfg || d.settings || d.cfg || {};
        const entries = (d.entries || []).map((x, i) => ({
          ...x,
          id: String(x.uid || x.id || `import-${i}`),
          userName: String(x.userName || x.employee || 'Operator'),
          lines: Array.isArray(x.lines) ? x.lines : [],
          team: Array.isArray(x.team) ? x.team : [],
          minutes: Number(x.minutes) || 0,
        }));
        if (!confirm(`Dodać brakujące pozycje z kopii do bazy firmowej?`)) return;
        state = {
          ...state,
          entries: [
            ...state.entries,
            ...entries.filter((e) => !state.entries.some((x) => x.id === e.id)),
          ],
          config: {
            ...state.config,
            ...cfg,
            teamRoles: Array.isArray(cfg.teamRoles)
              ? cfg.teamRoles
              : Array.isArray(cfg.roles)
                ? cfg.roles
                : state.config.teamRoles,
            scrapReasons: Array.isArray(cfg.scrapReasons)
              ? cfg.scrapReasons
              : Array.isArray(cfg.reasons)
                ? cfg.reasons
                : state.config.scrapReasons,
          },
        };
        if (save('Zaimportowano kopię Karty pracy')) {
          tab = 'card';
          render();
          say(`Zaimportowano ${entries.length} pozycji.`);
        }
      } catch (err) {
        say(err.message || 'Nie udało się wczytać kopii.');
      } finally {
        e.target.value = '';
      }
    });
    root.querySelectorAll('[data-card-action]').forEach(
      (b) =>
        (b.onclick = async () => {
          const act = b.dataset.cardAction;
          if (act === 'import-local') {
            if (!can('config')) return;
            try {
              const raw = localStorage.getItem('emburn-mes-2-demo-karta-v1');
              if (!raw) return say('Brak lokalnej kopii Karty pracy w tej przeglądarce.');
              const local = JSON.parse(raw);
              if (!Array.isArray(local.entries)) throw Error('Nieprawidłowa lokalna kopia.');
              const incoming = local.entries
                .filter((e) => e.id && !state.entries.some((x) => x.id === e.id))
                .map((e) => ({
                  ...e,
                  id: String(e.id),
                  lines: Array.isArray(e.lines) ? e.lines : [],
                  team: Array.isArray(e.team) ? e.team : [],
                }));
              if (!incoming.length) return say('Brak nowych pozycji do importu.');
              if (
                !confirm(
                  'Dodać ' +
                    incoming.length +
                    ' lokalnych pozycji do bazy firmowej? Istniejące wpisy pozostaną bez zmian.',
                )
              )
                return;
              state.entries.push(...incoming);
              if (save('Zaimportowano lokalną kopię Karty pracy')) render();
            } catch (e) {
              say('Nie udało się odczytać kopii: ' + e.message);
            }
            return;
          }
          if (act === 'refresh') {
            if (dirty && !confirm('Odrzucić niezapisane zmiany formularza?')) return;
            await refreshCard(true);
            return;
          }
          if (act === 'new') {
            plannedDraft = null;
            draftOpen = true;
            editingId = '';
            render();
            return;
          }
          if (act === 'close-form') {
            plannedDraft = null;
            draftOpen = false;
            editingId = '';
            render();
            return;
          }
          if (act === 'today') {
            day = today();
            calendar.month = day.slice(0, 7);
            render();
            return;
          }
          if (act === 'add-team') {
            const box = b.closest('fieldset'),
              row = document.createElement('div');
            row.className = 'card-team-row';
            row.innerHTML = `<select name="teamName">${options(state.config.employees, '')}</select><input name="teamRole" placeholder="Rola" list="card-roles"><input name="teamMinutes" type="number" min="0" placeholder="Czas [min]"><button type="button">Usuń</button>`;
            box.insertBefore(row, b);
            row.querySelector('button').onclick = () => row.remove();
            row.querySelector('select').focus();
            return;
          }
          if (act === 'add-line') {
            const box = b.closest('fieldset'),
              row = document.createElement('div');
            row.className = 'card-line-row';
            row.innerHTML = `<label>Ilość<input name="lineQ" type="number" min="0" step="0.01"></label><label>Jednostka<select name="lineU">${options(state.config.units, state.config.units[0]?.name)}</select></label><label>Przelicznik na bazową<input name="lineF" type="number" min="0" step="0.01" placeholder="opcjonalnie"></label><button type="button">Usuń</button>`;
            box.insertBefore(row, b);
            row.querySelector('button').onclick = () => row.remove();
            row.querySelector('input').focus();
            return;
          }
          if (act === 'remove-team' || act === 'remove-line') {
            const row = b.closest(act === 'remove-team' ? '.card-team-row' : '.card-line-row');
            if (act === 'remove-line' && root.querySelectorAll('.card-line-row').length <= 1)
              return;
            row?.remove();
            return;
          }
          if (act === 'edit') {
            if (
              !can('editAll') &&
              state.entries.find((x) => x.id === b.dataset.id)?.userName !== operator
            )
              return say('Brak uprawnień do edycji.');
            const e = state.entries.find((x) => x.id === b.dataset.id);
            if (e) {
              draftOpen = true;
              editingId = e.id;
              operator = e.userName;
              tab = 'card';
              render();
            }
            return;
          }
          if (act === 'restore') {
            if (!can('editAll'))
              return say('Przywracanie wymaga uprawnienia do edycji cudzych kart.');
            const row = state.log.find((x) => x.id === b.dataset.id);
            if (!row?.entry) return;
            const restored = { ...row.entry, id: uid(), created: Date.now(), updated: Date.now() };
            state.entries.push(restored);
            if (save('Przywrócono pozycję', restored)) {
              render();
              say('Przywrócono pozycję z dziennika.');
            }
            return;
          }
          if (act === 'delete') {
            const e = state.entries.find((x) => x.id === b.dataset.id);
            if (
              !e ||
              (!can('editAll') && e.userName !== operator) ||
              !confirm('Usunąć tę pozycję?')
            )
              return;
            state.entries = state.entries.filter((x) => x.id !== e.id);
            if (save('Usunięto pozycję', e)) {
              render();
              say('Usunięto pozycję.');
            }
            return;
          }
          if (act === 'month-prev' || act === 'month-next') {
            const [y, m] = calendar.month.split('-').map(Number),
              d = new Date(y, m - 1 + (act === 'month-prev' ? -1 : 1), 1);
            calendar.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            day = `${calendar.month}-01`;
            render();
            return;
          }
          if (act === 'pdf-day' || act === 'pdf-period' || act === 'pdf-stats') {
            const list =
              act === 'pdf-day'
                ? visibleEntries().filter((x) => x.date === day)
                : act === 'pdf-period'
                  ? filtered(calendarPeriod())
                  : filtered(range);
            await pdf(list, act);
            return;
          }
          if (act === 'export-json') {
            const blob = new Blob(
                [
                  JSON.stringify(
                    { format: 'emburn-mes-2-demo-karta', version: 1, data: state },
                    null,
                    2,
                  ),
                ],
                { type: 'application/json' },
              ),
              a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `karta-pracy-2-${today()}.json`;
            a.click();
            URL.revokeObjectURL(a.href);
          }
        }),
    );
    root.querySelectorAll('[data-calendar-mode]').forEach(
      (b) =>
        (b.onclick = () => {
          calendar.mode = b.dataset.calendarMode;
          render();
        }),
    );
    root.querySelectorAll('[data-calendar-day]').forEach(
      (b) =>
        (b.onclick = () => {
          day = b.dataset.calendarDay;
          calendar.mode = 'day';
          render();
        }),
    );
  }
  async function pdf(list, kind) {
    if (!can('export'))
      return say('Brak uprawnień do eksportu PDF. Zmień je w Konfiguracji Karty pracy.');
    try {
      let Pdf = window.jspdf?.jsPDF;
      if (!Pdf) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = new URL('./vendor/jspdf-3.0.3.min.js', location.href).href;
          script.onload = resolve;
          script.onerror = reject;
          document.head.append(script);
        });
        Pdf = window.jspdf?.jsPDF;
      }
      if (!Pdf)
        throw Error(
          'Nie udało się uruchomić lokalnego generatora PDF. Odśwież stronę i spróbuj ponownie.',
        );
      const doc = new Pdf({ unit: 'mm', format: 'a4', orientation: 'landscape' }),
        pageW = 297,
        left = 12,
        right = 12,
        usable = pageW - left - right,
        navy = [21, 59, 101],
        blue = [44, 96, 185],
        pale = [235, 242, 250],
        muted = [91, 111, 135];
      let font = 'helvetica';
      try {
        const res = await fetch('./vendor/bobina-font.ttf');
        if (res.ok) {
          const bytes = new Uint8Array(await res.arrayBuffer());
          let bin = '';
          for (const x of bytes) bin += String.fromCharCode(x);
          doc.addFileToVFS('karta.ttf', btoa(bin));
          doc.addFont('karta.ttf', 'Karta', 'normal');
          font = 'Karta';
        }
      } catch {
        warnOptional('karta: opcjonalna operacja nie powiodła się.');
      }
      doc.setFont(font);
      let y = 12;
      const put = (text, x, yy, size = 8, color = navy, style = 'normal', opts = {}) => {
        doc.setFont(font, style);
        doc.setFontSize(size);
        doc.setTextColor(...color);
        doc.text(String(text ?? ''), x, yy, opts);
      };
      const newPage = () => {
        doc.addPage('a4', 'landscape');
        y = 12;
        header(true);
      };
      const ensure = (h) => {
        if (y + h > 195) newPage();
      };
      const header = (repeat) => {
        if (!repeat) {
          doc.setFillColor(...navy);
          doc.rect(0, 0, pageW, 24, 'F');
          put(state.config.company || 'EMBURN MES', left, 8, 8, [255, 255, 255], 'bold');
          const title =
            kind === 'pdf-day'
              ? 'KARTA PRACY · KARTA DZIENNA'
              : kind === 'pdf-period'
                ? 'KARTA PRACY · ZESTAWIENIE OKRESU'
                : 'KARTA PRACY · STATYSTYKI SZCZEGÓŁOWE';
          put(title, left, 17, 15, [255, 255, 255], 'bold');
          put(
            `Wygenerowano ${new Date().toLocaleString('pl-PL')}`,
            pageW - right,
            17,
            7,
            [220, 232, 245],
            'normal',
            { align: 'right' },
          );
          y = 31;
        } else {
          doc.setFillColor(...navy);
          doc.rect(0, 0, pageW, 8, 'F');
          put('KARTA PRACY · CIĄG DALSZY', left, 5.5, 7, [255, 255, 255], 'bold');
          y = 14;
        }
      };
      const section = (t) => {
        ensure(11);
        doc.setFillColor(...pale);
        doc.rect(left, y, usable, 8, 'F');
        doc.setFillColor(...blue);
        doc.rect(left, y, 2, 8, 'F');
        put(t, left + 5, y + 5.5, 9, navy, 'bold');
        y += 11;
      };
      const kpis = (items) => {
        const gap = 3,
          w = (usable - gap * (items.length - 1)) / items.length,
          h = 17;
        ensure(h + 3);
        items.forEach((it, i) => {
          const x = left + i * (w + gap);
          doc.setFillColor(...pale);
          doc.setDrawColor(202, 216, 233);
          doc.roundedRect(x, y, w, h, 1.5, 1.5, 'FD');
          put(it[0].toUpperCase(), x + 3, y + 5, 6, muted, 'bold');
          put(it[1], x + 3, y + 12.5, 10, navy, 'bold');
        });
        y += h + 4;
      };
      const table = (heads, rows, widths, fs = 7) => {
        const total = widths.reduce((a, b) => a + b, 0);
        if (Math.abs(total - usable) > 1) throw Error('Błąd układu tabeli PDF.');
        const drawHead = () => {
          let x = left;
          doc.setFillColor(...navy);
          doc.rect(left, y, total, 8, 'F');
          heads.forEach((h, i) => {
            put(h, x + 1.4, y + 5.4, 6.2, [255, 255, 255], 'bold');
            x += widths[i];
          });
          y += 8;
        };
        ensure(8);
        drawHead();
        rows.forEach((row, ri) => {
          const wrapped = row.map((v, i) => doc.splitTextToSize(String(v ?? '—'), widths[i] - 3));
          const lines = Math.max(1, ...wrapped.map((a) => a.length)),
            rh = Math.max(7, lines * 3.2 + 2);
          if (y + rh > 195) {
            newPage();
            drawHead();
          }
          let x = left;
          doc.setFillColor(...(ri % 2 ? [255, 255, 255] : [246, 249, 252]));
          doc.setDrawColor(213, 224, 237);
          doc.rect(left, y, total, rh, 'FD');
          row.forEach((_, i) => {
            if (i) doc.line(x, y, x, y + rh);
            put(wrapped[i], x + 1.4, y + 3.6, fs, navy, 'normal');
            x += widths[i];
          });
          y += rh;
        });
        y += 3;
      };
      const sum = summary(list),
        unitText = (o) =>
          Object.entries(o || {})
            .map(([u, q]) => `${fmt(q)} ${u}`)
            .join(' · ') || '—',
        personRows = list.flatMap((e) => [
          { ...e, team: [] },
          ...(e.team || []).map((m) => ({
            ...e,
            userName: m.userName,
            role: m.role,
            minutes: Number(m.minutes) || 0,
            lines: [],
            scrap: null,
            team: [],
          })),
        ]),
        group = (source, key) => {
          const map = new Map();
          source.forEach((e) => {
            const k = key(e) || '—',
              g = map.get(k) || { key: k, count: 0, minutes: 0, units: {}, scrap: {} };
            g.count++;
            g.minutes += Number(e.minutes) || 0;
            for (const l of e.lines || []) g.units[l.u] = (g.units[l.u] || 0) + (Number(l.q) || 0);
            if (e.scrap?.q) g.scrap[e.scrap.u] = (g.scrap[e.scrap.u] || 0) + Number(e.scrap.q);
            map.set(k, g);
          });
          return [...map.values()].sort((a, b) => String(a.key).localeCompare(String(b.key), 'pl'));
        },
        groupTable = (title, rows) => {
          if (!rows.length) return;
          section(title);
          table(
            ['Nazwa', 'Pozycji', 'Godz. (osobo)', 'Ilości wykonane', 'Braki'],
            rows.map((g) => [
              g.key,
              String(g.count),
              fmtH(g.minutes),
              unitText(g.units),
              unitText(g.scrap),
            ]),
            [58, 22, 32, 89, 72],
            7,
          );
        };
      header(false);
      const dateScope =
          kind === 'pdf-day'
            ? `${dateLabel(day)} · ${new Intl.DateTimeFormat('pl-PL', { weekday: 'long' }).format(new Date(`${day}T12:00:00`))}`
            : kind === 'pdf-period'
              ? `${dateLabel(calendarPeriod().from)} – ${dateLabel(calendarPeriod().to)} · ${calendar.mode === 'week' ? 'tydzień' : calendar.mode === 'month' ? 'miesiąc' : 'dzień'}`
              : `${dateLabel(range.from)} – ${dateLabel(range.to)}`,
        activeFilter = kind === 'pdf-period' ? calendar : range;
      put(`Okres: ${dateScope}`, left, y, 10, navy, 'bold');
      put(
        `Osoba: ${kind === 'pdf-day' ? operator : activeFilter.operator || 'wszyscy'}   ·   Zmiana: ${activeFilter.shift || 'wszystkie'}   ·   Typ: ${activeFilter.type || 'wszystkie'}`,
        left,
        y + 6,
        8,
        muted,
      );
      y += 12;
      const people = new Set(
          list.flatMap((e) =>
            [e.userName, ...(e.team || []).map((m) => m.userName)].filter(Boolean),
          ),
        ),
        kpiUnits = unitText(sum.units),
        kpiScrap = unitText(sum.scrap);
      kpis([
        ['Pozycje', String(list.length)],
        ['Godziny (osobo)', `${fmtH(sum.minutes)} h`],
        ['Czas pracy', `${Math.floor(sum.minutes / 60)} h ${sum.minutes % 60} min`],
        ['Wykonano', kpiUnits],
        ['Braki', kpiScrap],
        ['Osoby', String(people.size)],
      ]);
      if (!list.length) {
        section('Brak danych');
        put(
          'W wybranym dniu lub okresie nie ma pozycji spełniających filtry.',
          left,
          y + 2,
          9,
          muted,
        );
        y += 9;
      } else if (kind === 'pdf-day') {
        section('Pozycje karty pracy');
        const dayRows = [...list].sort((a, b) =>
          String(a.from || '').localeCompare(String(b.from || '')),
        );
        table(
          [
            '#',
            'Zmiana',
            'Typ pracy',
            'Zlecenie / towar',
            'Stanowisko',
            'Czas i przerwa',
            'Godz.',
            'Ilości',
            'Braki',
            'Zespół / role',
            'Uwagi',
          ],
          dayRows.map((e, i) => [
            String(i + 1),
            state.config.shifts.find((s) => String(s.id) === String(e.shift))?.name || e.shift,
            e.type,
            e.order,
            e.station,
            e.from && e.to
              ? `${e.from}–${e.to}${e.breakMin ? ` · przerwa ${e.breakMin} min` : ''}`
              : '—',
            fmtH(entryMinutes(e)),
            quantity(e),
            e.scrap?.q
              ? `${fmt(e.scrap.q)} ${e.scrap.u}${e.scrap.r ? ` (${e.scrap.r})` : ''}`
              : '—',
            [
              e.userName,
              ...(e.team || []).map((m) => `${m.userName}${m.role ? ` (${m.role})` : ''}`),
            ].join(', '),
            e.notes || '—',
          ]),
          [8, 18, 28, 30, 22, 29, 15, 32, 20, 38, 33],
          6.5,
        );
        section('Podsumowanie dnia');
        table(
          ['Wskaźnik', 'Wartość', 'Wskaźnik', 'Wartość'],
          [
            [
              'Liczba pozycji',
              String(sum.count),
              'Osobogodziny',
              `${fmtH(sum.minutes)} h (${Math.floor(sum.minutes / 60)}:${String(sum.minutes % 60).padStart(2, '0')})`,
            ],
            ['Ilości wykonane', kpiUnits, 'Braki', kpiScrap],
            [
              'Osoby w pracy',
              String(people.size),
              'Zmiany',
              [
                ...new Set(
                  list.map(
                    (e) =>
                      state.config.shifts.find((s) => String(s.id) === String(e.shift))?.name ||
                      e.shift,
                  ),
                ),
              ].join(', ') || '—',
            ],
          ],
          [44, 92, 44, 93],
          8,
        );
        ensure(24);
        y += 4;
        put('Podpis operatora: ______________________________', left, y + 7, 8, muted);
        put('Podpis przełożonego: ______________________________', pageW / 2, y + 7, 8, muted);
        y += 14;
      } else {
        groupTable(
          'Wyniki według operatora',
          group(personRows, (e) => e.userName),
        );
        groupTable(
          'Wyniki według typu pracy',
          group(list, (e) => e.type),
        );
        groupTable(
          'Wyniki według dnia',
          group(list, (e) => dateLabel(e.date)),
        );
        groupTable(
          'Wyniki według zlecenia / towaru',
          group(list, (e) => e.order),
        );
        groupTable(
          'Wyniki według stanowiska',
          group(list, (e) => e.station),
        );
        const down = list.filter((e) => e.downReason || typeDef(e.type).down);
        if (down.length) {
          const d = group(down, (e) => e.downReason || '(bez podanej przyczyny)');
          groupTable('Przestoje według przyczyny', d);
        }
        section('Szczegółowy rejestr wpisów');
        table(
          [
            '#',
            'Data',
            'Zmiana',
            'Operator / zespół',
            'Typ pracy',
            'Zlecenie',
            'Stanowisko',
            'Od–do / przerwa',
            'Godz.',
            'Ilości',
            'Braki',
            'Uwagi',
          ],
          [...list]
            .sort(
              (a, b) =>
                a.date.localeCompare(b.date) ||
                String(a.from || '').localeCompare(String(b.from || '')),
            )
            .map((e, i) => [
              String(i + 1),
              dateLabel(e.date),
              state.config.shifts.find((s) => String(s.id) === String(e.shift))?.name || e.shift,
              [
                e.userName,
                ...(e.team || []).map((m) => `${m.userName}${m.role ? ` (${m.role})` : ''}`),
              ].join(', '),
              e.type,
              e.order,
              e.station,
              e.from && e.to ? `${e.from}–${e.to}${e.breakMin ? ` / ${e.breakMin} min` : ''}` : '—',
              fmtH(entryMinutes(e)),
              quantity(e),
              e.scrap?.q ? `${fmt(e.scrap.q)} ${e.scrap.u}` : '—',
              e.notes || '—',
            ]),
          [7, 17, 18, 25, 27, 22, 20, 25, 14, 30, 18, 50],
          6.2,
        );
      }
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setDrawColor(202, 216, 233);
        doc.line(left, 201, pageW - right, 201);
        put(
          `${state.config.footer || 'Emburn MES · Karta pracy'}   ·   Dokument wewnętrzny`,
          left,
          205,
          6.5,
          muted,
        );
        put(`Strona ${i} / ${pages}`, pageW - right, 205, 6.5, muted, 'normal', { align: 'right' });
      }
      doc.save(`karta-pracy-${kind}-${today()}.pdf`);
      say('Utworzono rozbudowany raport PDF.');
    } catch (err) {
      say(err.message || 'Nie udało się wygenerować PDF.');
    }
  }
  let dirty = false,
    refreshing = false;
  async function refreshCard(force = false) {
    if (
      saving ||
      refreshing ||
      !root.isConnected ||
      !location.hash.includes('/modul/karta') ||
      (!force &&
        (dirty ||
          (root.contains(document.activeElement) &&
            document.activeElement?.matches('input,select,textarea'))))
    )
      return;
    refreshing = true;
    const previous = saved;
    try {
      await load();
      if (force || JSON.stringify(previous) !== JSON.stringify(saved)) {
        dirty = false;
        render();
        if (force) say('Odświeżono dane z bazy.');
      }
    } catch (e) {
      if (force) say('Nie udało się odświeżyć danych: ' + e.message);
    } finally {
      refreshing = false;
    }
  }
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
  const timer = setInterval(() => {
    if (!root.isConnected || !location.hash.includes('/modul/karta')) {
      clearInterval(timer);
      controller.abort();
      return;
    }
    if (!document.hidden) void refreshCard();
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
