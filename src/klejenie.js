import { installProductionRefresh } from './auto-refresh.js?v=mes2-56';
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=mes2-56';
import { sharedSession } from './shared-session.js?v=mes2-56';
import { loadVendorAsset } from './vendor-assets.js?v=mes2-56';
// Klejenie 2.0 — etap 3, lokalny moduł demonstracyjny.
const KEY = 'emburn-mes-2-demo-klejenie-v1';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const num = (v) => (Number(v) || 0).toLocaleString('pl-PL', { maximumFractionDigits: 1 });
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const uid = () =>
  globalThis.crypto?.randomUUID?.() || `glue-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const glueProgress = (value, target) => {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  return `<div class="packing-progress ${pct >= 100 ? 'is-packed' : ''}"><i style="width:${pct}%"></i></div><small>${num(value)} / ${num(target)} · ${pct.toFixed(1).replace('.', ',')}%</small>`;
};
const defaults = {
  entries: [],
  corrections: [],
  legacyOrders: [],
  log: [],
  config: {
    employees: ['Operator'],
    shift: '1',
    people: 1,
    shiftH: 7.5,
    workDays: 5,
    fcWin: 7,
    normDef: 0,
    norms: {},
    suspPct: 60,
    reasons: ['Uszkodzenie mechaniczne', 'Wada materiału'],
    causeWrappers: [],
    causeCartons: [],
    causeFilters: [],
    causeDisplay: [],
    company: '',
    footer: '',
    pdfHistory: true,
    idleMin: 30,
  },
};

export async function mountKlejenie(root) {
  const role = sharedSession.member?.role || 'operator',
    can = (key) => role === 'admin' || sharedSession.permissions.has(key);
  let reportRange = { from: today().slice(0, 8) + '01', to: today(), order: '' };
  let upstreamData = { orders: [] },
    state,
    tab = 'orders',
    saving = false,
    viewFrom = String(today().slice(0, 8)) + '01',
    viewTo = today();
  root.innerHTML = '<section class="panel">Wczytywanie Klejenia ze wspólnej bazy…</section>';
  async function load() {
    const snap = await sharedSession.client.request('rpc/mes2_glue_snapshot', {
      method: 'POST',
      body: {},
    });
    upstreamData = snap;
    state = {
      ...structuredClone(defaults),
      entries: snap.entries || [],
      corrections: snap.corrections || [],
      log: snap.log || [],
      config: { ...defaults.config, ...snap.config },
    };
  }
  try {
    await load();
  } catch (error) {
    root.innerHTML =
      '<section class="panel" role="alert">Nie udało się pobrać Klejenia. ' +
      esc(error.message) +
      '</section>';
    return;
  }
  const status = (message) => {
    const el = root.querySelector('#glue-status');
    if (el) el.textContent = message;
  };
  async function apply(changes, action) {
    if (saving || !changes.length) return;
    saving = true;
    try {
      await sharedSession.client.request('rpc/mes2_glue_apply', {
        method: 'POST',
        body: { p_changes: changes },
      });
      await load();
      draw();
      status('');
    } catch (error) {
      status('Nie udało się potwierdzić zapisu. Odśwież dane przed ponowieniem. ' + error.message);
    } finally {
      saving = false;
    }
  }
  function commit(next, action) {
    const changes = [];
    for (const e of next.entries) {
      const old = state.entries.find((x) => x.id === e.id);
      if (!old) changes.push({ op: 'entry.insert', data: e });
      else if (JSON.stringify(old) !== JSON.stringify(e))
        changes.push({ op: 'entry.update', data: e });
    }
    for (const e of state.entries)
      if (!next.entries.some((x) => x.id === e.id))
        changes.push({ op: 'entry.delete', data: { id: e.id, orderId: e.orderId } });
    for (const c of next.corrections)
      if (!state.corrections.some((x) => x.id === c.id))
        changes.push({ op: 'correction.insert', data: c });
    if (JSON.stringify(next.config) !== JSON.stringify(state.config))
      changes.push({ op: 'config.save', data: next.config });
    void apply(changes, action);
    return false;
  }
  function upstream() {
    return {
      bobina: { orders: upstreamData.orders || [], entries: [], plans: upstreamData.plans || {} },
      packing: { entries: [] },
    };
  }
  function model() {
    const by = new Map();
    for (const o of upstreamData.orders || [])
      by.set(String(o.id), {
        id: String(o.id),
        name: String(o.name || '—'),
        target: Number(o.target) || 0,
        closed: !!o.closed,
        paper: String(o.paper || ''),
        produced: Number(o.produced) || 0,
        packed: Number(o.packed) || 0,
        shortage: Number(o.shortage) || 0,
        packWaste: Number(o.packWaste) || 0,
        glued: Number(o.glued) || 0,
        wasteWrappers: Number(o.wasteWrappers) || 0,
        wasteCartons: Number(o.wasteCartons) || 0,
        wasteFilters: Number(o.wasteFilters) || 0,
        wasteDisplay: Number(o.wasteDisplay) || 0,
        legacyCount: 0,
      });
    for (const o of state.legacyOrders || [])
      if (!by.has(String(o.id)))
        by.set(String(o.id), {
          id: String(o.id),
          name: String(o.name || '—'),
          target: Number(o.target) || 0,
          closed: !!o.closed,
          paper: String(o.paper || ''),
          produced: 0,
          packed: 0,
          shortage: 0,
          packWaste: 0,
          glued: 0,
          wasteWrappers: 0,
          wasteCartons: 0,
          wasteFilters: 0,
          wasteDisplay: 0,
          legacy: true,
          legacyCount: 0,
        });
    for (const o of by.values()) {
      o.wip1 = Math.max(0, o.produced - o.packed - o.shortage);
      o.wip2 = o.packed - o.glued;
      o.totalGlueWaste = o.wasteWrappers + o.wasteCartons + o.wasteFilters + o.wasteDisplay;
    }
    return [...by.values()];
  }
  function normalizeImport(payload) {
    if (payload?.format === 'emburn-mes-2-demo-klejenie') {
      const d = payload.data;
      if (!Array.isArray(d?.entries) || !Array.isArray(d?.corrections))
        throw Error('Kopia Klejenia 2.0 nie zawiera wymaganych list.');
      return {
        ...defaults,
        ...d,
        legacyOrders: Array.isArray(d.legacyOrders) ? d.legacyOrders : [],
        config: { ...defaults.config, ...d.config },
      };
    }
    if (payload?.format !== 'system-produkcji/klejenie')
      throw Error(
        'Nieznany format. Wybierz eksport Klejenia 1.0 (system-produkcji/klejenie) albo kopię demo Klejenia 2.0.',
      );
    const d = payload.data || payload,
      s = d.settings || {},
      current = upstream().bobina.orders || [],
      legacyOrders = [],
      ids = new Map(),
      key = (x) =>
        String(x || '')
          .trim()
          .replace(/s+/g, ' ')
          .toLocaleLowerCase('pl');
    const resolve = (name, id, target = 0, paper = '') => {
      const direct = current.find((o) => String(o.id) === String(id)),
        found = direct || current.find((o) => key(o.name) === key(name));
      if (found) return String(found.id);
      const k = key(name) || `legacy-id-${id || 'unknown'}`;
      if (ids.has(k)) return ids.get(k);
      const legacyId = `legacy-klejenie-${legacyOrders.length + 1}`;
      ids.set(k, legacyId);
      legacyOrders.push({
        id: legacyId,
        name: String(name || `Zlecenie historyczne ${legacyOrders.length + 1}`),
        target: Number(target) || 0,
        paper: String(paper || ''),
        closed: false,
      });
      return legacyId;
    };
    // Eksport 1.0 może zawierać nieużywane zlecenia. Dopasowujemy tylko zlecenia występujące we wpisach i korektach.
    const oldEntries = Array.isArray(d.entries) ? d.entries : [],
      correctionRows = [
        ...(Array.isArray(d.corr) ? d.corr : []),
        ...oldEntries.filter((e) => e?.kind === 'corr'),
      ],
      corrections = correctionRows
        .map((e, i) => ({
          id: String(e.uid || e.id || `legacy-klejenie-corr-${i}`),
          date: String(e.date || today()),
          orderId: resolve(e.order, e.orderId),
          field:
            e.corr_field === 'rolls_rejected'
              ? 'wasteDisplay'
              : e.corr_field === 'produced'
                ? 'produced'
                : null,
          delta: (Number(e.corr_cnt) || 0) - (Number(e.corr_sys) || 0),
          reason: String(e.corr_reason || 'Korekta zaimportowana z 1.0'),
          note: String(e.notes || ''),
        }))
        .filter((c) => c.field && c.delta);
    const entries = oldEntries
      .filter((e) => e && e.kind !== 'corr' && e.kind !== 'plan' && e.kind !== 'shift')
      .map((e, i) => {
        const name = String(e.order || e.orderName || ''),
          orderId = resolve(name, e.orderId, 0, e.paper),
          employees =
            Array.isArray(e.employees) && e.employees.length
              ? e.employees.map(String)
              : [String(e.employee || 'Operator')];
        return {
          id: String(e.uid || e.id || `legacy-klejenie-entry-${i}`),
          orderId,
          date: String(e.date || e.day || ''),
          shift: String(e.shift || s.default_shift || '1'),
          employees,
          people: Number(e.people) || employees.length || 1,
          hours: Number(e.hours) || Number(s.shift_hours) || 8,
          down: Number(e.down) || 0,
          produced: Number(e.produced) || 0,
          wasteWrappers: Number(e.waste_covers) || 0,
          wasteCartons: Number(e.waste_cartons) || 0,
          wasteFilters: Number(e.waste_filters) || 0,
          wasteDisplay: Number(e.rolls_rejected) || 0,
          reason: String(e.waste_reason || ''),
          componentReason: String(
            [e.reason_covers, e.reason_cartons, e.reason_filters, e.reason_display]
              .filter(Boolean)
              .join('; ') ||
              e.waste_reason ||
              '',
          ),
          notes: String(e.notes || ''),
          by: String(e.by || ''),
          wip: e.wip !== false,
          legacyImported: true,
        };
      });
    const workDays = /sob/i.test(String(s.work_days))
        ? 6
        : /nd/i.test(String(s.work_days))
          ? 7
          : Number(s.work_days) || 5,
      config = {
        ...defaults.config,
        employees: Array.isArray(s.employees) ? s.employees.map(String) : defaults.config.employees,
        shift: String(s.default_shift || '1'),
        people: Number(s.default_people) || 1,
        idleMin: Number(s.idle_min) || 0,
        workDays,
        fcWin: Number(s.fc_window) || 7,
        shiftH: Number(s.shift_hours) || 8,
        normDef: Number(s.norm_default) || 0,
        norms: s.norms && typeof s.norms === 'object' && !Array.isArray(s.norms) ? s.norms : {},
        suspPct: Number(s.susp_pct) || 60,
        reasons: Array.isArray(s.waste_reasons) ? s.waste_reasons.map(String) : [],
        causeWrappers: Array.isArray(s.waste_reasons_covers)
          ? s.waste_reasons_covers.map(String)
          : [],
        causeCartons: Array.isArray(s.waste_reasons_cartons)
          ? s.waste_reasons_cartons.map(String)
          : [],
        causeFilters: Array.isArray(s.waste_reasons_filters)
          ? s.waste_reasons_filters.map(String)
          : [],
        causeDisplay: Array.isArray(s.waste_reasons_display)
          ? s.waste_reasons_display.map(String)
          : [],
        company: String(s.company || ''),
        footer: String(s.report_footer || ''),
        pdfHistory: s.pdf_history !== 'NIE' && s.pdf_history !== false,
      };
    return { ...defaults, entries, corrections, legacyOrders, config, log: [] };
  }
  const shifts = (entries) => new Set(entries.map((e) => `${e.date}|${e.shift}`)).size;
  function sectionTabs() {
    return [
      ['orders', 'Zlecenia', can('klejenie.orders.view')],
      ['plan', 'Plan produkcji', can('klejenie.plan.view')],
      [
        'entry',
        'Wpisy produkcyjne',
        can('klejenie.entry.add') ||
          can('klejenie.entry.read_own') ||
          can('klejenie.entry.read_all'),
      ],
      ['summary', 'Podsumowanie', can('klejenie.summary.view')],
      ['balance', 'Bilans zleceń', can('klejenie.balance.view')],
      ['waste', 'Odpad', can('klejenie.waste.view')],
      [
        'corrections',
        'Korekty',
        can('klejenie.corrections.view') || can('klejenie.corrections.add'),
      ],
      ['reports', 'Raporty', can('klejenie.reports.export')],
      ['config', 'Konfiguracja', can('klejenie.config.view') || can('klejenie.config.manage')],
      ['data', 'Import / eksport', can('klejenie.data.import_export')],
      ['log', 'Log', can('klejenie.log.view')],
    ].filter((x) => x[2]);
  }
  function draw() {
    const allowed = sectionTabs();
    if (!allowed.length) {
      root.innerHTML = '<section class="panel">Brak uprawnień do widoków Klejenia.</section>';
      return;
    }
    if (!allowed.some((x) => x[0] === tab)) tab = allowed[0][0];
    const orders = model(),
      cfg = state.config,
      employees = cfg.employees?.length ? cfg.employees : ['Operator'],
      entryList = can('klejenie.entry.read_all')
        ? state.entries
        : can('klejenie.entry.read_own')
          ? state.entries.filter((e) => e.employeeId === sharedSession.member?.id)
          : [];
    const header = moduleHeading(
      'Klejenie',
      3,
      'Rejestruj klejenie, kontroluj WIP 2 i rozliczaj odpady. Zlecenia i WIP 2 pochodzą ze wspólnej bazy firmowej. Wpisy są zapisywane we wspólnej bazie firmowej.',
    );
    const total = (k) => orders.reduce((a, o) => a + (Number(o[k]) || 0), 0),
      kpis = `<section class="production-metrics"><div class="packing-kpis"><div><small>Wykonano klejenie</small><b>${num(total('glued'))} szt.</b></div><div><small>WIP 2 · do klejenia</small><b>${num(total('wip2'))} szt.</b></div><div><small>Odpad komponentów</small><b>${num(total('totalGlueWaste'))} szt.</b></div><div><small>Wpisy</small><b>${num(entryList.length)}</b></div></div></section>`;
    const nav = `<nav class="online-tabs" aria-label="Sekcje Klejenia">${sectionTabs()
      .map(
        ([key, label]) =>
          `<button type="button" class="online-tab ${tab === key ? 'active' : ''}" data-glue-tab="${key}" aria-selected="${tab === key}">${label}</button>`,
      )
      .join(
        '',
      )}<button type="button" class="online-tab" data-glue-refresh>Odśwież dane</button></nav>`;
    const orderTable = (rows, full = false) =>
      `<div class="packing-table-wrap"><table><thead><tr><th>Zlecenie</th><th>Cel</th><th>Bobina wykonała</th><th>Spakowano</th>${full ? '<th>Braki rolek</th><th>Odpad pak.</th>' : ''}<th>Wykonano · klejenie</th><th>Dostępne do klejenia · WIP 2</th><th>Postęp klejenia</th><th>Na Etapie 1</th></tr></thead><tbody>${rows.map((o) => `<tr><td>${esc(o.name)}</td><td>${num(o.target)}</td><td>${num(o.produced)}</td><td>${num(o.packed)}</td>${full ? `<td>${num(o.shortage)}</td><td>${num(o.packWaste)}</td>` : ''}<td>${num(o.glued)}</td><td><strong>${num(o.wip2)}</strong></td><td>${glueProgress(o.glued, o.target)}</td><td>${o.produced ? 'tak' : 'nie'}</td></tr>`).join('') || '<tr><td colspan="10">Brak zleceń w bazie firmowej poprzednich etapów.</td></tr>'}</tbody></table></div>`;
    let body = '';
    if (tab === 'entry') {
      const available = orders.filter((o) => o.wip2 > 0);
      body = `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">KOLEJKA · WIP 2</span><h2>Do klejenia</h2><p>Dostępna ilość to spakowana produkcja pomniejszona o wykonanie Klejenia.</p></div><label>Szukaj zlecenia<input id="glue-queue-search" placeholder="Numer lub nazwa"></label></div><div id="glue-queue-table">${orderTable(available)}</div></section>
      <section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">REJESTR PRODUKCJI</span><h2>Nowy wpis klejenia</h2><p>Wpis zużywa dostępną ilość WIP 2.</p></div></div>${
        can('klejenie.entry.add') && orders.length
          ? `<form id="glue-entry-form" class="demo-form"><div class="online-form-grid"><label>Zlecenie<select name="orderId" required><option value="">Wybierz zlecenie…</option>${available.map((o) => `<option value="${esc(o.id)}">${esc(o.name)} · WIP 2: ${num(o.wip2)} szt.</option>`).join('')}</select></label><label>Data<input name="date" type="date" value="${today()}" required></label><label>Zmiana<select name="shift"><option ${cfg.shift === '1' ? 'selected' : ''}>1</option><option ${cfg.shift === '2' ? 'selected' : ''}>2</option><option ${cfg.shift === '3' ? 'selected' : ''}>3</option></select></label><label>Ilość osób<input name="people" type="number" min="1" max="2" value="${Math.min(2, Number(cfg.people) || 1)}" required></label><label>Pracownik 1<select name="employee1" required>${employees.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label><label>Pracownik 2<select name="employee2"><option value="">— brak —</option>${employees.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label><label>Czas pracy [h]<input name="hours" type="number" min="0" max="16" step="0.25" value="${Number(cfg.shiftH) || 7.5}" required></label><label>Przestój [min]<input name="down" type="number" min="0" value="0"></label><label>Wykonano [szt.]<input name="produced" type="number" min="0" step="1" value="0" required></label><label>Odpad okładek [szt.]<input name="wasteWrappers" type="number" min="0" step="1" value="0"></label><label>Odpad kartoników [szt.]<input name="wasteCartons" type="number" min="0" step="1" value="0"></label><label>Odpad filtrów [szt.]<input name="wasteFilters" type="number" min="0" step="1" value="0"></label><label>Odpad display [szt.]<input name="wasteDisplay" type="number" min="0" step="1" value="0"></label><label>Powód odpadu<select name="reason"><option value="">— brak —</option>${(cfg.reasons || []).map((x) => `<option>${esc(x)}</option>`).join('')}<option>Inne</option></select></label><label>Przyczyna komponentu<select name="componentReason"><option value="">— brak —</option>${[
              ...(cfg.causeWrappers || []),
              ...(cfg.causeCartons || []),
              ...(cfg.causeFilters || []),
              ...(cfg.causeDisplay || []),
            ]
              .filter((x, i, a) => a.indexOf(x) === i)
              .map((x) => `<option>${esc(x)}</option>`)
              .join(
                '',
              )}</select></label><label class="packing-wide">Uwagi<textarea name="notes" rows="2"></textarea></label></div><p class="panel-note" id="glue-available-note">Wybierz zlecenie, aby sprawdzić dostępny WIP 2.</p><button class="button" type="submit">Dodaj wpis klejenia</button></form>`
          : '<div class="empty-state"><h3>Brak zleceń</h3><p>Najpierw dodaj lokalne zlecenie w Bobinie i zarejestruj pakowanie w etapie 2.</p></div>'
      }</section>
      <section class="panel online-panel"><h2>Historia wpisów</h2>${entryFilters()}<div id="glue-entry-history">${entriesTable(entryList)}</div></section>`;
    } else if (tab === 'orders')
      body = `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">WSPÓLNA LISTA ZLECEŃ</span><h2>Postęp zleceń</h2><p>Zlecenia tworzy etap 1. Dane odświeżają się z Bobiny i Pakowania.</p></div></div>${orderTable(orders, true)}</section><section class="panel online-panel"><h2>Lista zleceń</h2>${simpleOrderTable(orders)}</section>`;
    else if (tab === 'plan') body = planMarkup(orders);
    else if (tab === 'summary') body = summaryMarkup();
    else if (tab === 'reports') body = reportsMarkup(orders);
    else if (tab === 'waste') body = wasteMarkup();
    else if (tab === 'balance') body = balanceMarkup(orders);
    else if (tab === 'corrections') body = correctionMarkup(orders);
    else if (tab === 'config') body = configMarkup(cfg);
    else if (tab === 'data') body = dataMarkup();
    else body = logMarkup();
    root.innerHTML =
      header +
      kpis +
      nav +
      `<div class="packing-content">${body}<p id="glue-status" class="packing-status" role="status" aria-live="polite"></p></div>`;
    bindModuleLogout(root);
    bind();
  }
  function entryFilters() {
    const orders = model(),
      people = state.config.employees || [];
    return `<div class="online-entry-filters"><label>Szukaj<input id="glue-history-search" placeholder="Zlecenie, osoba, uwagi"></label><label>Zlecenie<select id="glue-history-order"><option value="">Wszystkie</option>${orders.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label><label>Pracownik<select id="glue-history-person"><option value="">Wszyscy</option>${people.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label><label>Od<input type="date" id="glue-history-from"></label><label>Do<input type="date" id="glue-history-to"></label></div><button type="button" class="button button-secondary" data-glue-clear-filters>Wyczyść filtry</button>`;
  }
  function entriesTable(rows) {
    const canManage = can('klejenie.entry.edit') || can('klejenie.entry.delete');
    return `<div class="packing-table-wrap"><table><thead><tr><th>Data</th><th>Zlecenie</th><th>Pracownicy</th><th>Zmiana</th><th>Osób</th><th>Wykonano</th><th>Odp. okładek</th><th>Odp. kart.</th><th>Odp. filtrów</th><th>Odp. display</th><th>Uwagi</th>${canManage ? '<th>Operacje</th>' : ''}</tr></thead><tbody>${
      rows
        .slice()
        .reverse()
        .map(
          (e) =>
            `<tr><td>${esc(e.date)}</td><td>${esc(model().find((o) => o.id === e.orderId)?.name || '')}</td><td>${esc((e.employees || []).join(', '))}</td><td>${esc(e.shift)}</td><td>${num(e.people)}</td><td>${num(e.produced)}</td><td>${num(e.wasteWrappers)}</td><td>${num(e.wasteCartons)}</td><td>${num(e.wasteFilters)}</td><td>${num(e.wasteDisplay)}</td><td>${esc(e.legacyImported && e.wip === false ? 'Wpis historyczny (poza WIP 2) · ' : '')}${esc(e.notes || '')}</td>${canManage ? `<td><button class="button button-secondary" data-glue-edit="${esc(e.id)}" ${can('klejenie.entry.edit') ? '' : 'hidden'}>Edytuj</button> <button class="button button-danger" data-glue-delete="${esc(e.id)}" ${can('klejenie.entry.delete') ? '' : 'hidden'}>Usuń</button></td>` : ''}</tr>`,
        )
        .join('') || `<tr><td colspan="${canManage ? 12 : 11}">Brak wpisów klejenia.</td></tr>`
    }</tbody></table></div>`;
  }
  function simpleOrderTable(os) {
    return `<div class="packing-table-wrap"><table><thead><tr><th>Zlecenie</th><th>Docelowo</th><th>Wykonano na Bobinie</th><th>Status</th></tr></thead><tbody>${os.map((o) => `<tr><td>${esc(o.name)}</td><td>${num(o.target)}</td><td>${num(o.produced)}</td><td>${o.closed ? 'zamknięte' : 'otwarte'}</td></tr>`).join('') || '<tr><td colspan="4">Brak zleceń.</td></tr>'}</tbody></table></div>`;
  }
  function planMarkup(os) {
    const { bobina } = upstream(),
      plans = bobina.plans || {},
      queue = [];
    for (const [machine, ids] of Object.entries(plans)) {
      for (const [i, id] of (ids || []).entries()) {
        const o = os.find((x) => x.id === String(id));
        if (o && !queue.some((x) => x.id === o.id)) queue.push({ ...o, machine, rank: i + 1 });
      }
    }
    for (const o of os)
      if (o.wip2 > 0 && !queue.some((x) => x.id === o.id))
        queue.push({ ...o, machine: '', rank: queue.length + 1 });
    return `<section class="panel online-panel"><div class="online-section-head"><div><h2>Plan produkcji</h2><p>Podgląd kolejności ustawionej w etapie 1. Edycja planu pozostaje w Bobinie.</p></div></div><p class="panel-note">Pokazano zlecenia z WIP 2 oraz kolejność znaną z planu Bobiny. Zlecenia bez WIP 2 nie trafiają do kolejki klejenia.</p><div class="packing-table-wrap"><table><thead><tr><th>#</th><th>Zlecenie</th><th>Maszyny Bobiny</th><th>Cel</th><th>Spakowano</th><th>Wykonano klejenie</th><th>Do klejenia (WIP 2)</th><th>Termin</th><th>Status</th></tr></thead><tbody>${
      queue
        .filter((o) => o.wip2 > 0)
        .map(
          (o, i) =>
            `<tr><td>${o.rank || i + 1}</td><td>${esc(o.name)}</td><td>${esc(o.machine || '—')}</td><td>${num(o.target)}</td><td>${num(o.packed)}</td><td>${num(o.glued)}</td><td><strong>${num(o.wip2)}</strong></td><td>${esc(bobina.orders.find((x) => String(x.id) === o.id)?.due || '—')}</td><td>${o.wip2 ? 'Do klejenia' : 'Zakończone'}</td></tr>`,
        )
        .join('') || '<tr><td colspan="9">Brak zleceń w kolejce klejenia.</td></tr>'
    }</tbody></table></div></section>`;
  }
  function dateRange() {
    return `<div class="online-form-grid"><label>Od<input type="date" id="glue-from" value="${viewFrom}"></label><label>Do<input type="date" id="glue-to" value="${viewTo}"></label></div>`;
  }
  function filteredEntries() {
    return state.entries.filter((e) => e.date >= viewFrom && e.date <= viewTo);
  }
  function forecastOrder(order) {
    const remaining = Math.max(0, Number(order.target) - Number(order.glued));
    if (!remaining) return 'zakończone';
    const byDate = new Map();
    for (const e of state.entries.filter((x) => x.orderId === order.id)) {
      byDate.set(e.date, (byDate.get(e.date) || 0) + (Number(e.produced) || 0));
    }
    const recent = [...byDate]
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, Math.max(1, Number(state.config.fcWin) || 7)),
      perDay = recent.length ? recent.reduce((a, [, v]) => a + v, 0) / recent.length : 0;
    if (!perDay) return 'brak danych';
    let days = Math.ceil(remaining / perDay),
      d = new Date(`${today()}T12:00:00`),
      workDays = Number(state.config.workDays) || 5;
    while (days > 0) {
      d.setDate(d.getDate() + 1);
      const day = d.getDay();
      if (
        workDays === 7 ||
        (workDays === 6 && day !== 0) ||
        (workDays === 5 && day !== 0 && day !== 6)
      )
        days--;
    }
    return `około ${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  }
  function summaryMarkup() {
    const es = filteredEntries(),
      os = model(),
      sum = (k) => es.reduce((a, e) => a + (Number(e[k]) || 0), 0),
      days = new Set(es.map((e) => e.date)).size,
      shiftCount = shifts(es),
      people = new Set(es.flatMap((e) => e.employees || [])),
      hours = es.reduce(
        (a, e) =>
          a +
          Math.max(0, (Number(e.hours) || 0) - (Number(e.down) || 0) / 60) *
            (Number(e.people) || 1),
        0,
      ),
      made = sum('produced'),
      waste =
        sum('wasteWrappers') + sum('wasteCartons') + sum('wasteFilters') + sum('wasteDisplay'),
      rate = hours ? made / hours : 0,
      normExpected = es.reduce((a, e) => {
        const o = os.find((x) => x.id === e.orderId),
          n = Number(state.config.norms?.[o?.paper]) || Number(state.config.normDef) || 0,
          net = Math.max(0, (Number(e.hours) || 0) - (Number(e.down) || 0) / 60);
        return a + n * net * (Number(e.people) || 1);
      }, 0),
      normFor = (o) => Number(state.config.norms?.[o.paper]) || Number(state.config.normDef) || 0,
      byWorker = new Map(),
      byPaper = new Map();
    for (const e of es) {
      const o = os.find((x) => x.id === e.orderId),
        n = e.employees?.length || 1,
        net = Math.max(0, (Number(e.hours) || 0) - (Number(e.down) || 0) / 60);
      for (const p of e.employees || ['—']) {
        const g = byWorker.get(p) || { shifts: new Set(), hours: 0, made: 0, down: 0 };
        g.shifts.add(`${e.date}|${e.shift}`);
        g.hours += (net * (Number(e.people) || 1)) / n;
        g.made += (Number(e.produced) || 0) / n;
        g.down += (Number(e.down) || 0) / n;
        byWorker.set(p, g);
      }
      const key = o?.paper || 'Bez typu papieru',
        g = byPaper.get(key) || { made: 0, hours: 0 };
      g.made += Number(e.produced) || 0;
      g.hours += net * (Number(e.people) || 1);
      byPaper.set(key, g);
    }
    const cards = `<div class="summary-metrics">${[
      ['Dni', days],
      ['Zmiany', shiftCount],
      ['Wpisy', es.length],
      ['Wykonano', `${num(made)} szt.`],
      ['Odpad okładek', `${num(sum('wasteWrappers'))} szt.`],
      ['Odpad kartoników', `${num(sum('wasteCartons'))} szt.`],
      ['Odpad filtrów', `${num(sum('wasteFilters'))} szt.`],
      ['Odpad display', `${num(sum('wasteDisplay'))} szt.`],
      ['Średnio / zmianę', num(shiftCount ? made / shiftCount : 0)],
      ['Osoby', people.size],
    ]
      .map(([k, v]) => `<div class="summary-metric"><span>${k}</span><strong>${v}</strong></div>`)
      .join('')}</div>`;
    const workerRows =
      [...byWorker]
        .map(([p, g]) => {
          const paper = os.find((o) =>
              es.find((e) => e.orderId === o.id && e.employees?.includes(p)),
            )?.paper,
            norm = normFor({ paper });
          return `<tr><td>${esc(p)}</td><td>${g.shifts.size}</td><td>${num(g.hours)}</td><td>${num(g.down / 60)}</td><td>${num(g.made)}</td><td>${num(g.hours ? g.made / g.hours : 0)}</td><td>${norm && g.hours ? `${Math.round((g.made / g.hours / norm) * 100)}%` : '—'}</td></tr>`;
        })
        .join('') || '<tr><td colspan="7">Brak wpisów.</td></tr>';
    const paperRows =
      [...byPaper]
        .map(([p, g]) => {
          const norm = Number(state.config.norms?.[p]) || Number(state.config.normDef) || 0;
          return `<tr><td>${esc(p)}</td><td>${num(norm) || '—'}</td><td>${num(g.made)}</td><td>${num(g.hours)}</td><td>${num(g.hours ? g.made / g.hours : 0)}</td><td>${norm && g.hours ? `${Math.round((g.made / g.hours / norm) * 100)}%` : '—'}</td></tr>`;
        })
        .join('') || '<tr><td colspan="6">Brak wpisów.</td></tr>';
    return `<div id="glue-summary-content"><section class="panel online-panel"><div class="online-section-head"><div><h2>Podsumowanie</h2><p>Wyniki Etapu 3 w wybranym okresie.</p></div></div>${dateRange()}${cards}</section><section class="panel online-panel"><h2>Wydajność względem normy</h2><p class="panel-note">Tempo liczone z wykonanych sztuk na osobogodzinę po odjęciu przestojów.</p><div class="packing-kpis"><div><small>Godziny pracy [os·h]</small><b>${num(hours)}</b></div><div><small>Przestoje [h]</small><b>${num(sum('down') / 60)}</b></div><div><small>Tempo [szt./os·h]</small><b>${num(rate)}</b></div><div><small>% normy / do sprawdzenia</small><b>${num(normExpected ? (made / normExpected) * 100 : 0)}% / ${
      es.filter((e) => {
        const o = os.find((x) => x.id === e.orderId),
          n = Number(state.config.norms?.[o?.paper]) || Number(state.config.normDef) || 0;
        const net = (Number(e.hours) || 0) - (Number(e.down) || 0) / 60;
        return (
          n &&
          net > 0 &&
          Number(e.produced) / (net * (Number(e.people) || 1)) <
            (n * (Number(state.config.suspPct) || 60)) / 100
        );
      }).length
    }</b></div></div><h3>Wg pracowników</h3><div class="packing-table-wrap"><table><thead><tr><th>Pracownik</th><th>Zmiany</th><th>Czas pracy [h]</th><th>Przestoje [h]</th><th>Wykonano · udział</th><th>Tempo [szt./os·h]</th><th>% normy</th></tr></thead><tbody>${workerRows}</tbody></table></div><h3>Wg papieru / produktu</h3><div class="packing-table-wrap"><table><thead><tr><th>Papier</th><th>Norma [szt./os·h]</th><th>Wykonano [szt.]</th><th>Godziny [os·h]</th><th>Tempo [szt./os·h]</th><th>% normy</th></tr></thead><tbody>${paperRows}</tbody></table></div></section><section class="panel online-panel"><h2>Statystyki, progres i prognoza per zlecenie</h2>${os.map((o) => `<article class="summary-order-card"><div class="summary-order-head"><div><span class="online-kicker">${o.closed ? 'ZAMKNIĘTE' : 'ZLECENIE'}</span><h3>${esc(o.name)}</h3></div><strong>${num(o.glued)} / ${num(o.target)}</strong></div>${glueProgress(o.glued, o.target)}<p class="summary-order-line">Pozostało do celu: <b>${num(Math.max(0, o.target - o.glued))} szt.</b> · WIP 2: <b>${num(o.wip2)} szt.</b> · prognoza ${o.glued >= o.target ? 'zakończone' : forecastOrder(o)}</p><div class="summary-order-stats"><span>Dni<strong>${new Set(es.filter((e) => e.orderId === o.id).map((e) => e.date)).size}</strong></span><span>Zmiany<strong>${shifts(es.filter((e) => e.orderId === o.id))}</strong></span><span>Wpisy<strong>${es.filter((e) => e.orderId === o.id).length}</strong></span><span>Wykonano<strong>${num(o.glued)}</strong></span><span>Odpad komponentów<strong>${num(o.totalGlueWaste)}</strong></span></div></article>`).join('') || '<p>Brak danych zleceń.</p>'}</section></div>`;
  }
  function wasteMarkup() {
    const es = filteredEntries(),
      groups = new Map(),
      items = [
        ['okładki', 'wasteWrappers'],
        ['kartoniki', 'wasteCartons'],
        ['filtry', 'wasteFilters'],
        ['display', 'wasteDisplay'],
      ];
    for (const e of es) {
      const key = e.componentReason || e.reason || '(bez przyczyny)',
        g = groups.get(key) || { okładki: 0, kartoniki: 0, filtry: 0, display: 0 };
      for (const [label, field] of items) g[label] += Number(e[field]) || 0;
      groups.set(key, g);
    }
    const totals = items.map(([label, field]) =>
        es.reduce((a, e) => a + (Number(e[field]) || 0), 0),
      ),
      grand = totals.reduce((a, b) => a + b, 0);
    return `<section class="panel online-panel"><h2>Odpad wg przyczyn</h2>${dateRange()}<div class="packing-table-wrap"><table><thead><tr><th>Przyczyna</th><th>Okładki [szt.]</th><th>Kartoniki [szt.]</th><th>Filtry [szt.]</th><th>Display [szt.]</th><th>Razem [szt.]</th><th>Udział</th></tr></thead><tbody>${
      [...groups]
        .map(([reason, g]) => {
          const t = items.reduce((a, [k]) => a + g[k], 0);
          return `<tr><td>${esc(reason)}</td>${items.map(([k]) => `<td>${num(g[k])}</td>`).join('')}<td>${num(t)}</td><td>${grand ? ((t / grand) * 100).toFixed(1).replace('.', ',') : '0,0'}%</td></tr>`;
        })
        .join('') || '<tr><td colspan="7">Brak odpadu w tym okresie.</td></tr>'
    }<tr><th>Razem</th>${totals.map((x) => `<th>${num(x)}</th>`).join('')}<th>${num(grand)}</th><th>100%</th></tr></tbody></table></div><button class="button button-secondary" data-glue-waste-csv>Eksport CSV</button><p class="panel-note">Przyczyny bez przypisania pozostają widoczne jako osobna pozycja.</p></section>`;
  }
  function balanceMarkup(os) {
    const sum = (k) => os.reduce((a, o) => a + (Number(o[k]) || 0), 0),
      scrap =
        sum('wasteWrappers') + sum('wasteCartons') + sum('wasteFilters') + sum('wasteDisplay'),
      rate = sum('produced') ? (sum('glued') / sum('produced')) * 100 : 0;
    return `<section class="panel online-panel"><div class="online-section-head"><div><h2>Bilans zleceń: Rolskiarka → Pakowanie → Klejenie</h2><p>Dane Etapów 1 i 2 są tylko do odczytu. Klejenie dopisuje wykonanie i własne odpady.</p></div></div><div class="online-form-grid"><label>Status<select id="glue-balance-status"><option value="">Wszystkie</option><option value="open">W toku</option><option value="closed">Zamknięte</option></select></label><label>Szukaj zlecenia<input id="glue-balance-search" placeholder="Numer lub nazwa"></label></div><div class="summary-metrics">${[
      ['Rolskiarka · wykonano', sum('produced')],
      ['Spakowano', sum('packed')],
      ['Klejenie · wykonano', sum('glued')],
      ['Straty komponentów', scrap],
      [
        'Straty % od rolsiarki',
        sum('produced') ? ((scrap / sum('produced')) * 100).toFixed(1) + '%' : '0,0%',
      ],
      ['Wydajność końcowa', rate.toFixed(1) + '%'],
      ['WIP 1 · czeka na pakowanie', sum('wip1')],
      ['WIP 2 · czeka na klejenie', sum('wip2')],
    ]
      .map(
        ([k, v]) => `<div class="summary-metric"><span>${k}</span><strong>${num(v)}</strong></div>`,
      )
      .join(
        '',
      )}</div><div id="glue-balance-table">${balanceTable(os)}</div><p class="panel-note">Bilans łączy etapy po nazwie zlecenia: produkcja Bobiny, pakowanie, wykonanie Klejenia oraz odpady komponentów. WIP 2 = spakowano − wykonano Klejenia.</p><button class="button button-secondary" data-glue-balance-csv>Eksport bilansu CSV</button></section>`;
  }
  function balanceTable(os) {
    return `<div class="packing-table-wrap"><table><thead><tr><th>Zlecenie</th><th>Cel</th><th>Bobina wykonała</th><th>Spakowano</th><th>Braki rolek</th><th>Odpad kartoników pak.</th><th>WIP 1</th><th>Klejenie wykonało</th><th>Odpad display</th><th>WIP 2</th><th>Odpady okł./kart./filtry</th><th>Straty</th><th>Wydajność %</th><th>Status</th></tr></thead><tbody>${os.map((o) => `<tr><td>${esc(o.name)}</td><td>${num(o.target)}</td><td>${num(o.produced)}</td><td>${num(o.packed)}</td><td>${num(o.shortage)}</td><td>${num(o.packWaste)}</td><td>${num(o.wip1)}</td><td>${num(o.glued)}</td><td>${num(o.wasteDisplay)}</td><td>${num(o.wip2)}</td><td>${num(o.wasteWrappers)} / ${num(o.wasteCartons)} / ${num(o.wasteFilters)}</td><td>${num(o.totalGlueWaste)}</td><td>${o.produced ? ((o.glued / o.produced) * 100).toFixed(1).replace('.', ',') : '0,0'}%</td><td>${o.wip2 < 0 ? '⚠ Klejenie pobrało więcej' : o.closed ? 'Zamknięte' : 'W toku'}${o.legacyCount ? `<br><small>${o.legacyCount} historycznych wpisów poza WIP</small>` : ''}</td></tr>`).join('') || '<tr><td colspan="14">Brak zleceń.</td></tr>'}</tbody></table></div>`;
  }
  function correctionMarkup(os) {
    return `<section class="panel online-panel"><h2>Korekta stanu · Etap 3 · Klejenie</h2><p>Koryguje liczbę wykonanych sztuk lub odpady komponentów. Korekta jest zapisana oddzielnie i zmienia WIP 2.</p><form id="glue-correction-form" class="demo-form"><div class="online-form-grid"><label>Zlecenie<select name="orderId" required>${os.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label><label>Korygowana wartość<select name="field"><option value="produced">Wykonane (klejenie) [szt.]</option><option value="wasteWrappers">Odpad okładek [szt.]</option><option value="wasteCartons">Odpad kartoników [szt.]</option><option value="wasteFilters">Odpad filtrów [szt.]</option><option value="wasteDisplay">Odpad display [szt.]</option></select></label><label>Stan w systemie [szt.]<input name="system" type="number" min="0" step="1" value="${num(os[0]?.glued || 0)}" readonly required></label><label>Stan faktyczny [szt.]<input name="actual" type="number" min="0" step="1" value="${num(os[0]?.glued || 0)}" required></label><label>Powód<select name="reason"><option>Inwentaryzacja</option><option>Błąd wpisu</option><option>Uszkodzenie</option><option>Inne</option></select></label><label>Uwaga<input name="note"></label></div><button class="button">Zapisz korektę</button></form><section class="panel online-panel"><h3>Historia korekt</h3><div class="packing-table-wrap"><table><thead><tr><th>Data</th><th>Zlecenie</th><th>Pole</th><th>Korekta (różnica)</th><th>Powód</th><th>Uwagi</th></tr></thead><tbody>${
      state.corrections
        .slice()
        .reverse()
        .map(
          (c) =>
            `<tr><td>${esc(c.date)}</td><td>${esc(os.find((o) => o.id === c.orderId)?.name || '')}</td><td>${{ produced: 'Wykonano (klejenie)', wasteWrappers: 'Odpad okładek', wasteCartons: 'Odpad kartoników', wasteFilters: 'Odpad filtrów', wasteDisplay: 'Odpad display' }[c.field] || c.field}</td><td>${c.delta > 0 ? '+' : ''}${num(c.delta)}</td><td>${esc(c.reason)}</td><td>${esc(c.note)}</td></tr>`,
        )
        .join('') || '<tr><td colspan="6">Brak korekt.</td></tr>'
    }</tbody></table></div></section></section>`;
  }
  function configMarkup(cfg) {
    const text = (a) => esc((cfg[a] || []).join(', '));
    return `<section class="panel online-panel"><h2>Produkcja i wartości domyślne</h2><form id="glue-config-form" class="demo-form"><div class="local-config-grid"><label>Pracownicy (po przecinku)<input name="employees" value="${text('employees')}"></label><label>Domyślna zmiana<select name="shift"><option ${cfg.shift === '1' ? 'selected' : ''}>1</option><option ${cfg.shift === '2' ? 'selected' : ''}>2</option><option ${cfg.shift === '3' ? 'selected' : ''}>3</option></select></label><label>Domyślna ilość osób<input name="people" type="number" min="1" max="2" value="${Number(cfg.people) || 1}"></label><label>Auto-wylogowanie [min]<input name="idleMin" type="number" min="0" value="${Number(cfg.idleMin) || 0}"></label><label>Dni pracy prognozy<select name="workDays"><option value="5" ${Number(cfg.workDays) === 5 ? 'selected' : ''}>Pn–Pt</option><option value="6" ${Number(cfg.workDays) === 6 ? 'selected' : ''}>Pn–Sob</option><option value="7" ${Number(cfg.workDays) === 7 ? 'selected' : ''}>Pn–Nd</option></select></label><label>Prognoza z ostatnich dni<input name="fcWin" type="number" min="1" max="90" value="${Number(cfg.fcWin) || 7}"></label><label>Przyczyny odpadu (po przecinku)<input name="reasons" value="${text('reasons')}"></label><label>Przyczyny okładek<input name="causeWrappers" value="${text('causeWrappers')}"></label><label>Przyczyny kartoników<input name="causeCartons" value="${text('causeCartons')}"></label><label>Przyczyny filtrów<input name="causeFilters" value="${text('causeFilters')}"></label><label>Przyczyny display<input name="causeDisplay" value="${text('causeDisplay')}"></label><label>Nazwa firmy w raporcie<input name="company" value="${esc(cfg.company || '')}"></label><label>Stopka raportu<input name="footer" value="${esc(cfg.footer || '')}"></label><label>Historia wpisów w raporcie<select name="pdfHistory"><option value="yes" ${cfg.pdfHistory !== false ? 'selected' : ''}>TAK</option><option value="no" ${cfg.pdfHistory === false ? 'selected' : ''}>NIE</option></select></label></div><section class="config-group"><h3>Normy Klejenia</h3><div class="local-config-grid"><label>Długość zmiany [h]<input name="shiftH" type="number" min="1" max="16" step="0.25" value="${Number(cfg.shiftH) || 7.5}"></label><label>Norma domyślna [szt./os·h]<input name="normDef" type="number" min="0" value="${Number(cfg.normDef) || 0}"></label><label>Do sprawdzenia poniżej [% normy]<input name="suspPct" type="number" min="0" max="200" value="${Number(cfg.suspPct) || 60}"></label></div><h3>Normy wg papieru (puste = norma domyślna)</h3><div class="local-config-grid">${[...new Set([...Object.keys(cfg.norms || {}), 'Biały 12.5 gsm', 'Czeski 14 gsm', 'Różowy', 'Unbleached'])].map((p, i) => `<label>${esc(p)} [szt./os·h]<input name="norm_${i}" type="number" min="0" value="${Number(cfg.norms?.[p]) || ''}"><input type="hidden" name="paper_${i}" value="${esc(p)}"></label>`).join('')}</div></section><section class="config-group"><h3>Raport PDF</h3><div class="local-config-grid"><label>Nazwa firmy<input name="company2" value="${esc(cfg.company || '')}"></label><label>Stopka raportu<input name="footer2" value="${esc(cfg.footer || '')}"></label></div></section><button class="button">Zapisz konfigurację lokalną</button></form></section>`;
  }
  function dataMarkup() {
    return '<section class="panel online-panel"><h2>Import / eksport</h2><p>Import JSON 1.0 lub kopii 2.0 dodaje brakujące wpisy do bazy firmowej. Istniejące wpisy pozostają bez zmian.</p><div class="packing-export-actions"><button class="button" data-glue-export>Eksportuj JSON</button><label class="button button-secondary">Importuj JSON<input type="file" data-glue-import accept="application/json" hidden></label><button class="button button-secondary" data-glue-local>Importuj lokalną kopię z przeglądarki</button></div></section>';
  }
  function logMarkup() {
    return `<section class="panel online-panel"><h2>Dziennik Klejenia</h2><div class="packing-table-wrap"><table><thead><tr><th>Czas</th><th>Rola</th><th>Zdarzenie</th></tr></thead><tbody>${
      state.log
        .slice()
        .reverse()
        .map(
          (x) =>
            `<tr><td>${new Date(x.ts).toLocaleString('pl-PL')}</td><td>${esc(x.role)}</td><td>${esc(x.action)}</td></tr>`,
        )
        .join('') || '<tr><td colspan="3">Brak zdarzeń.</td></tr>'
    }</tbody></table></div></section>`;
  }
  async function importToDatabase(payload) {
    const next = normalizeImport(payload);
    if (next.legacyOrders?.length)
      throw Error(
        'Brak powiązania z Bobiną: ' +
          next.legacyOrders.map((o) => o.name).join(', ') +
          '. Najpierw dopasuj zlecenia w Bobinie.',
      );
    const known = new Set((upstreamData.orders || []).map((o) => String(o.id)));
    const stableId = async (kind, id) => {
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id)))
        return String(id);
      const bytes = new Uint8Array(
        await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode('mes2-glue:' + kind + ':' + id),
        ),
      ).slice(0, 16);
      bytes[6] = (bytes[6] & 15) | 80;
      bytes[8] = (bytes[8] & 63) | 128;
      const h = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
      return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join(
        '-',
      );
    };
    const changes = [];
    for (const e of next.entries) {
      if (!known.has(String(e.orderId))) throw Error('Wpis ma nieznane zlecenie: ' + e.orderId);
      changes.push({
        op: 'entry.import',
        data: { ...e, id: await stableId('entry', e.id), wip: e.wip !== false },
      });
    }
    for (const c of next.corrections) {
      if (!known.has(String(c.orderId))) throw Error('Korekta ma nieznane zlecenie: ' + c.orderId);
      changes.push({
        op: 'correction.import',
        data: { ...c, id: await stableId('correction', c.id) },
      });
    }
    if (!changes.length) throw Error('Brak wpisów i korekt do importu.');
    if (
      !confirm(
        'Importować ' +
          next.entries.length +
          ' wpisów i ' +
          next.corrections.length +
          ' korekt do bazy firmowej? Ustawienia pozostaną bez zmian.',
      )
    )
      return;
    await apply(changes, 'Import Klejenia');
  }
  function bind() {
    root.querySelector('[data-glue-refresh]')?.addEventListener('click', async () => {
      if (saving) return;
      try {
        await load();
        draw();
        status('Odświeżono dane z bazy firmowej.');
      } catch (error) {
        status(error.message);
      }
    });
    root.querySelectorAll('[data-glue-tab]').forEach(
      (b) =>
        (b.onclick = () => {
          tab = b.dataset.glueTab;
          draw();
        }),
    );
    bindReports();
    root.querySelector('#glue-queue-search')?.addEventListener('input', () => {
      const q = root.querySelector('#glue-queue-search').value.toLocaleLowerCase('pl'),
        box = root.querySelector('#glue-queue-table');
      if (box)
        box.innerHTML = orderTable(
          model().filter((o) => o.wip2 > 0 && o.name.toLocaleLowerCase('pl').includes(q)),
        );
    });
    const glueForm = root.querySelector('#glue-entry-form'),
      glueNote = root.querySelector('#glue-available-note');
    const syncGlueAvailability = () => {
      if (!glueForm || !glueNote) return;
      const order = model().find((o) => o.id === glueForm.elements.orderId.value);
      glueNote.textContent = order
        ? `Dostępny WIP 2 dla wybranego zlecenia: ${num(order.wip2)} szt.`
        : 'Wybierz zlecenie, aby sprawdzić dostępny WIP 2.';
    };
    glueForm?.elements.orderId.addEventListener('change', syncGlueAvailability);
    syncGlueAvailability();
    root.querySelector('#glue-entry-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!can('klejenie.entry.add')) return;
      const f = new FormData(e.currentTarget),
        o = model().find((x) => x.id === String(f.get('orderId'))),
        people = Number(f.get('people')),
        hours = Number(f.get('hours')),
        down = Number(f.get('down')),
        produced = Number(f.get('produced')),
        employees = [String(f.get('employee1') || ''), String(f.get('employee2') || '')].filter(
          Boolean,
        ),
        wasteWrappers = Number(f.get('wasteWrappers')),
        wasteCartons = Number(f.get('wasteCartons')),
        wasteFilters = Number(f.get('wasteFilters')),
        wasteDisplay = Number(f.get('wasteDisplay'));
      if (
        !o ||
        !String(f.get('date')) ||
        !Number.isInteger(people) ||
        people < 1 ||
        people > 2 ||
        employees.length !== people ||
        ![hours, down, produced, wasteWrappers, wasteCartons, wasteFilters, wasteDisplay].every(
          (x) => Number.isFinite(x) && x >= 0,
        ) ||
        ![produced, wasteWrappers, wasteCartons, wasteFilters, wasteDisplay].every(
          Number.isInteger,
        ) ||
        hours > 16 ||
        down > hours * 60
      ) {
        status(`Sprawdź dane wpisu i wybierz dokładnie ${people} pracowników.`);
        return;
      }
      if (produced > o.wip2) {
        status(`Wpis przekracza dostępny WIP 2 (${num(o.wip2)} szt.).`);
        return;
      }
      const entry = {
        id: uid(),
        employeeId: sharedSession.member?.id,
        orderId: o.id,
        date: String(f.get('date')),
        shift: String(f.get('shift')),
        employees,
        people,
        hours,
        down,
        produced,
        wasteWrappers,
        wasteCartons,
        wasteFilters,
        wasteDisplay,
        reason: String(f.get('reason') || ''),
        componentReason: String(f.get('componentReason') || ''),
        notes: String(f.get('notes') || ''),
      };
      if (commit({ ...state, entries: [...state.entries, entry] }, 'Dodano wpis Klejenia')) {
        draw();
        status('Zapisano wpis Klejenia. WIP 2 został przeliczony.');
      }
    });
    const updateHistory = () => {
      const q = (root.querySelector('#glue-history-search')?.value || '').toLocaleLowerCase('pl'),
        o = root.querySelector('#glue-history-order')?.value || '',
        person = root.querySelector('#glue-history-person')?.value || '',
        from = root.querySelector('#glue-history-from')?.value || '',
        to = root.querySelector('#glue-history-to')?.value || '',
        es = state.entries.filter(
          (x) =>
            (!o || x.orderId === o) &&
            (!person || (x.employees || []).includes(person)) &&
            (!from || x.date >= from) &&
            (!to || x.date <= to) &&
            (!q ||
              [x.notes, x.reason, model().find((y) => y.id === x.orderId)?.name, ...x.employees]
                .join(' ')
                .toLocaleLowerCase('pl')
                .includes(q)),
        );
      const box = root.querySelector('#glue-entry-history');
      if (box) box.innerHTML = entriesTable(es);
      bindEntryActions(box);
    };
    for (const el of root.querySelectorAll(
      '#glue-history-search,#glue-history-order,#glue-history-person,#glue-history-from,#glue-history-to',
    ))
      el.addEventListener(el.id === 'glue-history-search' ? 'input' : 'change', updateHistory);
    root.querySelector('[data-glue-clear-filters]')?.addEventListener('click', () => {
      for (const el of root.querySelectorAll(
        '#glue-history-search,#glue-history-order,#glue-history-person,#glue-history-from,#glue-history-to',
      ))
        el.value = '';
      updateHistory();
    });
    bindEntryActions(root);
    const correctionForm = root.querySelector('#glue-correction-form'),
      syncCorrection = () => {
        const order = model().find((x) => x.id === correctionForm?.elements.orderId.value),
          field = correctionForm?.elements.field.value,
          current = Number(order?.[field]) || 0;
        if (correctionForm) {
          correctionForm.elements.system.value = current;
          correctionForm.elements.actual.value = current;
        }
      };
    correctionForm?.elements.orderId.addEventListener('change', syncCorrection);
    correctionForm?.elements.field.addEventListener('change', syncCorrection);
    correctionForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!can('klejenie.corrections.add')) return;
      const f = new FormData(e.currentTarget),
        orderId = String(f.get('orderId')),
        field = String(f.get('field')),
        system = Number(f.get('system')),
        actual = Number(f.get('actual')),
        delta = actual - system,
        o = model().find((x) => x.id === orderId),
        current = o?.[field];
      if (
        !o ||
        ![system, actual].every((x) => Number.isInteger(x) && x >= 0) ||
        system !== current ||
        current + delta < 0 ||
        (field === 'produced' && current + delta > o.packed)
      ) {
        status('Korekta jest nieprawidłowa lub przekracza stan etapu.');
        return;
      }
      if (!delta) {
        status('Stan faktyczny i systemowy są takie same — korekta wynosi 0.');
        return;
      }
      const c = {
        id: uid(),
        date: today(),
        orderId,
        field,
        delta,
        reason: String(f.get('reason')),
        note: String(f.get('note') || ''),
      };
      if (commit({ ...state, corrections: [...state.corrections, c] }, 'Dodano korektę Klejenia'))
        draw();
    });
    root.querySelector('#glue-config-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!can('klejenie.config.manage')) return;
      const f = new FormData(e.currentTarget),
        split = (k) =>
          String(f.get(k) || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        norms = {};
      for (const [k, v] of f.entries())
        if (k.startsWith('paper_')) {
          const i = k.slice(6),
            paper = String(v),
            norm = Number(f.get(`norm_${i}`));
          if (norm > 0) norms[paper] = norm;
        }
      const config = {
        ...state.config,
        employees: split('employees'),
        shift: String(f.get('shift')),
        people: Number(f.get('people')) || 1,
        idleMin: Number(f.get('idleMin')) || 0,
        workDays: Number(f.get('workDays')) || 5,
        fcWin: Number(f.get('fcWin')) || 7,
        reasons: split('reasons'),
        causeWrappers: split('causeWrappers'),
        causeCartons: split('causeCartons'),
        causeFilters: split('causeFilters'),
        causeDisplay: split('causeDisplay'),
        company: String(f.get('company2') || f.get('company') || ''),
        footer: String(f.get('footer2') || f.get('footer') || ''),
        pdfHistory: String(f.get('pdfHistory')) !== 'no',
        shiftH: Number(f.get('shiftH')) || 7.5,
        normDef: Number(f.get('normDef')) || 0,
        norms,
        suspPct: Number(f.get('suspPct')) || 60,
      };
      if (commit({ ...state, config }, 'Zmieniono konfigurację')) {
        draw();
        status('Zapisano konfigurację lokalną.');
      }
    });
    root
      .querySelector('[data-glue-export]')
      ?.addEventListener('click', () =>
        download(
          JSON.stringify(
            { format: 'emburn-mes-2-demo-klejenie', version: 1, data: state },
            null,
            2,
          ),
          'klejenie-demo.json',
          'application/json',
        ),
      );
    root.querySelector('[data-glue-import]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !can('klejenie.data.import_export')) return;
      try {
        if (file.size > 5 * 1024 * 1024) throw Error('Plik przekracza 5 MB.');
        await importToDatabase(JSON.parse(await file.text()));
      } catch (error) {
        status(error.message || 'Nie udało się wczytać pliku.');
      } finally {
        e.target.value = '';
      }
    });
    root.querySelector('[data-glue-local]')?.addEventListener('click', async () => {
      if (!can('klejenie.data.import_export')) return;
      try {
        const data = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (!data) throw Error('Brak lokalnej kopii Klejenia.');
        await importToDatabase({ format: 'emburn-mes-2-demo-klejenie', data });
      } catch (error) {
        status(error.message);
      }
    });
    root.querySelector('[data-glue-waste-csv]')?.addEventListener('click', () => {
      const rows = [
        ['Przyczyna', 'Okładki', 'Kartoniki', 'Filtry', 'Display'],
        ...filteredEntries().map((e) => [
          e.componentReason || e.reason,
          e.wasteWrappers,
          e.wasteCartons,
          e.wasteFilters,
          e.wasteDisplay,
        ]),
      ];
      download(
        '\ufeff' +
          rows
            .map((r) => r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(';'))
            .join('\r\n'),
        'klejenie-odpad.csv',
        'text/csv;charset=utf-8',
      );
    });
    root.querySelector('[data-glue-balance-csv]')?.addEventListener('click', () => {
      const rows = [
        [
          'Zlecenie',
          'Cel',
          'Bobina',
          'Spakowano',
          'Braki rolek',
          'Odpad kartoników pak.',
          'WIP 1',
          'Klejenie',
          'Odpady okładek',
          'Odpady kartoników',
          'Odpady filtrów',
          'Odpad display',
          'WIP 2',
        ],
        ...model().map((o) => [
          o.name,
          o.target,
          o.produced,
          o.packed,
          o.shortage,
          o.packWaste,
          o.wip1,
          o.glued,
          o.wasteWrappers,
          o.wasteCartons,
          o.wasteFilters,
          o.wasteDisplay,
          o.wip2,
        ]),
      ];
      download(
        '\ufeff' +
          rows
            .map((r) => r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(';'))
            .join('\r\n'),
        'bilans-zlecen-klejenie.csv',
        'text/csv;charset=utf-8',
      );
    });
    root.querySelector('#glue-balance-search')?.addEventListener('input', filterBalance);
    root.querySelector('#glue-balance-status')?.addEventListener('change', filterBalance);
  }
  function bindEntryActions(scope) {
    scope?.querySelectorAll('[data-glue-delete]').forEach(
      (b) =>
        (b.onclick = () => {
          if (!can('klejenie.entry.delete') || !confirm('Usunąć lokalny wpis Klejenia?')) return;
          if (
            commit(
              { ...state, entries: state.entries.filter((x) => x.id !== b.dataset.glueDelete) },
              'Usunięto wpis Klejenia',
            )
          )
            draw();
        }),
    );
    scope?.querySelectorAll('[data-glue-edit]').forEach(
      (b) =>
        (b.onclick = () => {
          if (!can('klejenie.entry.edit')) return;
          const e = state.entries.find((x) => x.id === b.dataset.glueEdit);
          if (!e) return;
          const value = prompt('Wykonano [szt.]:', String(e.produced));
          if (value === null) return;
          const n = Number(value),
            o = model().find((x) => x.id === e.orderId),
            other = state.entries
              .filter((x) => x.orderId === e.orderId && x.id !== e.id)
              .reduce((a, x) => a + (Number(x.produced) || 0), 0);
          if (!Number.isInteger(n) || n < 0 || other + n > o.packed) {
            status('Wartość jest nieprawidłowa lub przekracza spakowaną ilość.');
            return;
          }
          if (
            commit(
              {
                ...state,
                entries: state.entries.map((x) => (x.id === e.id ? { ...x, produced: n } : x)),
              },
              'Edytowano wpis Klejenia',
            )
          )
            draw();
        }),
    );
  }
  function filterBalance() {
    const q = (root.querySelector('#glue-balance-search')?.value || '').toLocaleLowerCase('pl'),
      s = root.querySelector('#glue-balance-status')?.value || '',
      rows = model().filter(
        (o) =>
          (!q || o.name.toLocaleLowerCase('pl').includes(q)) &&
          (!s || (s === 'closed') === o.closed),
      ),
      box = root.querySelector('#glue-balance-table');
    if (box) box.innerHTML = balanceTable(rows);
  }
  function reportsMarkup(orders) {
    return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">RAPORTY · ETAP 3</span><h2>Raporty Klejenia</h2><p>Pobierz raport dla wybranego zlecenia i okresu. Zakres jest niezależny od Podsumowania.</p></div></div><div class="online-form-grid"><label>Zlecenie<select id="glue-report-order"><option value="">Wszystkie zlecenia</option>${orders.map((o) => `<option value="${esc(o.id)}" ${reportRange.order === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label><label>Od<input type="date" id="glue-report-from" value="${esc(reportRange.from)}"></label><label>Do<input type="date" id="glue-report-to" value="${esc(reportRange.to)}"></label></div><div class="packing-export-actions"><button type="button" class="button" data-glue-report-pdf>Pobierz PDF</button>${can('bobina.entry.read_all') && can('pakowanie.entry.read_all') && can('klejenie.entry.read_all') ? '<button type="button" class="button" data-glue-full-report>Pełny raport zlecenia PDF</button>' : ''}<button type="button" class="button button-secondary" data-glue-report-sheet="xlsx">Excel (.xlsx)</button><button type="button" class="button button-secondary" data-glue-report-sheet="ods">ODS</button><button type="button" class="button button-secondary" data-glue-report-csv>CSV</button><button type="button" class="button button-secondary" data-glue-report-sheet="xml">XML</button></div><p class="panel-note">PDF zawiera wyniki okresu, bilans zleceń, wydajność pracowników i papierów oraz historię wpisów zgodnie z konfiguracją.</p></section>`;
  }
  function bindReports() {
    const order = root.querySelector('#glue-report-order');
    if (!order) return;
    const from = root.querySelector('#glue-report-from'),
      to = root.querySelector('#glue-report-to');
    const read = () => {
      reportRange = { order: order.value, from: from.value, to: to.value };
      if (!reportRange.from || !reportRange.to || reportRange.from > reportRange.to) {
        status('Wybierz poprawny zakres dat raportu.');
        return false;
      }
      return true;
    };
    for (const el of [order, from, to]) el.addEventListener('change', read);
    root.querySelector('[data-glue-report-pdf]').onclick = () => {
      if (read()) exportSummaryPdf(reportRange);
    };
    root.querySelector('[data-glue-full-report]')?.addEventListener('click', () => {
      if (!read()) return;
      if (!reportRange.order) {
        status('Wybierz jedno zlecenie.');
        return;
      }
      exportSummaryPdf(reportRange, true);
    });
    root.querySelectorAll('[data-glue-report-sheet]').forEach(
      (button) =>
        (button.onclick = async () => {
          if (!read()) return;
          try {
            const xlsx = await loadVendorAsset('xlsx');
            if (!xlsx) throw new Error('Eksport arkusza nie jest dostępny.');
            const rows = [
              [
                'Data',
                'Zlecenie',
                'Pracownicy',
                'Zmiana',
                'Wykonano',
                'Odpad okładek',
                'Odpad kartoników',
                'Odpad filtrów',
                'Odpad display',
                'Uwagi',
              ],
              ...reportEntries(reportRange).map((e) => [
                e.date,
                model().find((o) => o.id === e.orderId)?.name || '',
                (e.employees || []).join(', '),
                e.shift,
                e.produced,
                e.wasteWrappers,
                e.wasteCartons,
                e.wasteFilters,
                e.wasteDisplay,
                e.notes,
              ]),
            ];
            const book = xlsx.utils.book_new();
            xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet(rows), 'Klejenie');
            const type = button.dataset.glueReportSheet;
            xlsx.writeFile(book, 'raport-klejenie.' + type, {
              bookType: type === 'xml' ? 'xlml' : type,
            });
          } catch (error) {
            status(error.message || 'Nie udało się przygotować arkusza.');
          }
        }),
    );
    root.querySelector('[data-glue-report-csv]').onclick = () => {
      if (!read()) return;
      const rows = [
        [
          'Data',
          'Zlecenie',
          'Pracownicy',
          'Zmiana',
          'Wykonano',
          'Odpad okładek',
          'Odpad kartoników',
          'Odpad filtrów',
          'Odpad display',
          'Uwagi',
        ],
        ...reportEntries(reportRange).map((e) => [
          e.date,
          model().find((o) => o.id === e.orderId)?.name || '',
          (e.employees || []).join(', '),
          e.shift,
          e.produced,
          e.wasteWrappers,
          e.wasteCartons,
          e.wasteFilters,
          e.wasteDisplay,
          e.notes,
        ]),
      ];
      download(
        '\ufeff' +
          rows
            .map((r) => r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(';'))
            .join('\r\n'),
        'raport-klejenie.csv',
        'text/csv;charset=utf-8',
      );
    };
  }
  function reportEntries(range) {
    return state.entries.filter(
      (e) =>
        e.date >= range.from && e.date <= range.to && (!range.order || e.orderId === range.order),
    );
  }
  async function exportSummaryPdf(range, full = false) {
    try {
      await loadVendorAsset('jspdf');
    } catch (error) {
      status(error.message || 'Nie udało się uruchomić generatora PDF.');
      return;
    }
    const Pdf = window.jspdf?.jsPDF;
    if (!Pdf) {
      status('Nie załadowała się lokalna biblioteka PDF.');
      return;
    }
    try {
      const history = full
        ? await sharedSession.client.request('rpc/mes2_order_report', {
            method: 'POST',
            body: { p_order: range.order, p_from: range.from, p_to: range.to },
          })
        : null;
      const es = reportEntries(range),
        os = model().filter((o) => !range.order || o.id === range.order),
        doc = new Pdf({ orientation: 'landscape', unit: 'mm', format: 'a4' }),
        W = 297,
        H = 210,
        M = 12,
        navy = [21, 56, 97],
        muted = [100, 120, 143],
        line = [206, 219, 233];
      const response = await fetch('./vendor/bobina-font.ttf');
      if (!response.ok) throw Error('Nie udało się załadować polskiej czcionki raportu.');
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = '';
      for (const b of bytes) binary += String.fromCharCode(b);
      doc.addFileToVFS('klejenie.ttf', btoa(binary));
      doc.addFont('klejenie.ttf', 'Klejenie', 'normal');
      let y = 30;
      const set = (size = 7, color = navy) => {
          doc.setFont('Klejenie', 'normal');
          doc.setFontSize(size);
          doc.setTextColor(...color);
        },
        fmt = (v) => Number(v || 0).toLocaleString('pl-PL', { maximumFractionDigits: 1 }),
        date = (s) =>
          String(s || '')
            .split('-')
            .reverse()
            .join('.');
      const heading = (continued) => {
        doc.setFillColor(...navy);
        doc.rect(0, 0, W, continued ? 17 : 25, 'F');
        set(continued ? 10 : 17, [255, 255, 255]);
        doc.text(
          continued ? 'Raport Klejenia · ciąg dalszy' : 'Raport Klejenia',
          M,
          continued ? 11 : 16,
        );
        if (!continued) {
          set(7, [220, 232, 245]);
          doc.text(
            `${state.config.company || 'EMBURN · MES 2.0'} · ${date(range.from)} — ${date(range.to)}`,
            M,
            22,
          );
        }
        y = continued ? 24 : 32;
      };
      const nextPage = () => {
        doc.addPage();
        heading(true);
      };
      heading(false);
      const table = (title, heads, rows, widths) => {
        set(11);
        if (y > H - 25) nextPage();
        doc.text(title, M, y);
        y += 4;
        const drawHead = () => {
          if (y + 10 > H - 14) nextPage();
          doc.setFillColor(...navy);
          doc.rect(M, y, W - M * 2, 8, 'F');
          set(6, [255, 255, 255]);
          let x = M;
          heads.forEach((v, i) => {
            doc.text(String(v), x + 1, y + 5, { maxWidth: widths[i] - 2 });
            x += widths[i];
          });
          y += 8;
        };
        drawHead();
        rows.forEach((row, index) => {
          const cells = row.map((v, i) =>
              doc.splitTextToSize(String(v ?? '—'), Math.max(4, widths[i] - 2)),
            ),
            rh = Math.min(18, Math.max(6, Math.max(...cells.map((c) => c.length)) * 3 + 2));
          if (y + rh > H - 14) {
            nextPage();
            drawHead();
          }
          if (index % 2 === 0) {
            doc.setFillColor(247, 249, 252);
            doc.rect(M, y, W - M * 2, rh, 'F');
          }
          doc.setDrawColor(...line);
          doc.line(M, y + rh, W - M, y + rh);
          set(6.2);
          let x = M;
          cells.forEach((cell, i) => {
            doc.text(cell.slice(0, 5), x + 1, y + 3.5, { maxWidth: widths[i] - 2 });
            x += widths[i];
          });
          y += rh;
        });
        y += 5;
      };
      const total = (k) => es.reduce((a, e) => a + (Number(e[k]) || 0), 0),
        shifts = new Set(es.map((e) => `${e.date}|${e.shift}`)).size,
        hours = es.reduce(
          (a, e) =>
            a +
            Math.max(0, (Number(e.hours) || 0) - (Number(e.down) || 0) / 60) *
              (Number(e.people) || 1),
          0,
        ),
        made = total('produced');
      table(
        'Wyniki okresu',
        ['Wskaźnik', 'Wartość', 'Wskaźnik', 'Wartość', 'Wskaźnik', 'Wartość'],
        [
          ['Wpisy', es.length, 'Dni pracy', new Set(es.map((e) => e.date)).size, 'Zmiany', shifts],
          [
            'Wykonano [szt.]',
            fmt(made),
            'Osobogodziny',
            fmt(hours),
            'Tempo [szt./os·h]',
            fmt(hours ? made / hours : 0),
          ],
          [
            'Odp. okładek',
            fmt(total('wasteWrappers')),
            'Odp. kartoników',
            fmt(total('wasteCartons')),
            'Odp. filtrów / display',
            fmt(total('wasteFilters') + total('wasteDisplay')),
          ],
        ],
        [45, 36, 45, 36, 45, 50],
      );
      table(
        'Bilans zleceń',
        ['Zlecenie', 'Cel', 'Bobina', 'Spakowano', 'Klejenie', 'WIP 2', 'Postęp klejenia'],
        os.map((o) => [
          o.name,
          fmt(o.target),
          fmt(o.produced),
          fmt(o.packed),
          fmt(o.glued),
          fmt(o.wip2),
          `${o.target ? Math.min(100, (o.glued / o.target) * 100).toFixed(1) : '0.0'}%`,
        ]),
        [58, 30, 30, 30, 30, 30, 49],
      );
      const byWorker = new Map(),
        byPaper = new Map();
      for (const e of es) {
        const o = os.find((x) => x.id === e.orderId),
          workers = e.employees?.length ? e.employees : ['—'],
          net = Math.max(0, (Number(e.hours) || 0) - (Number(e.down) || 0) / 60),
          share = workers.length;
        for (const person of workers) {
          const g = byWorker.get(person) || { shifts: new Set(), hours: 0, made: 0, down: 0 };
          g.shifts.add(`${e.date}|${e.shift}`);
          g.hours += (net * (Number(e.people) || 1)) / share;
          g.made += (Number(e.produced) || 0) / share;
          g.down += (Number(e.down) || 0) / share;
          byWorker.set(person, g);
        }
        const key = o?.paper || 'Bez typu papieru',
          g = byPaper.get(key) || { hours: 0, made: 0 };
        g.hours += net * (Number(e.people) || 1);
        g.made += Number(e.produced) || 0;
        byPaper.set(key, g);
      }
      table(
        'Wyniki według pracowników',
        [
          'Pracownik',
          'Zmiany',
          'Czas pracy [h]',
          'Przestój [h]',
          'Wykonano [szt.]',
          'Tempo [szt./os·h]',
          '% normy',
        ],
        [...byWorker].map(([person, g]) => {
          const order = os.find((o) =>
              es.some((e) => e.orderId === o.id && (e.employees || []).includes(person)),
            ),
            norm = Number(state.config.norms?.[order?.paper]) || Number(state.config.normDef) || 0,
            tempo = g.hours ? g.made / g.hours : 0;
          return [
            person,
            g.shifts.size,
            fmt(g.hours),
            fmt(g.down / 60),
            fmt(g.made),
            fmt(tempo),
            norm && tempo ? `${Math.round((tempo / norm) * 100)}%` : '—',
          ];
        }),
        [42, 24, 35, 28, 35, 42, 30],
      );
      table(
        'Wyniki według papieru / produktu',
        [
          'Papier',
          'Norma [szt./os·h]',
          'Wykonano [szt.]',
          'Godziny [os·h]',
          'Tempo [szt./os·h]',
          '% normy',
        ],
        [...byPaper].map(([paper, g]) => {
          const norm = Number(state.config.norms?.[paper]) || Number(state.config.normDef) || 0,
            tempo = g.hours ? g.made / g.hours : 0;
          return [
            paper,
            norm ? fmt(norm) : '—',
            fmt(g.made),
            fmt(g.hours),
            fmt(tempo),
            norm && tempo ? `${Math.round((tempo / norm) * 100)}%` : '—',
          ];
        }),
        [46, 40, 38, 38, 45, 39],
      );
      if (full || state.config.pdfHistory !== false)
        table(
          'Historia wpisów',
          [
            'Data',
            'Zlecenie',
            'Pracownicy',
            'Zm.',
            'Osób',
            'Wykonano',
            'Odpady okł./kart./filtr./disp.',
            'Uwagi',
          ],
          es.map((e) => [
            date(e.date),
            os.find((o) => o.id === e.orderId)?.name || '',
            (e.employees || []).join(', '),
            e.shift,
            e.people,
            fmt(e.produced),
            `${fmt(e.wasteWrappers)} / ${fmt(e.wasteCartons)} / ${fmt(e.wasteFilters)} / ${fmt(e.wasteDisplay)}`,
            e.notes || e.reason || '—',
          ]),
          [25, 42, 38, 12, 15, 27, 64, 70],
        );
      if (history) {
        table(
          'Historia Bobiny',
          ['Data', 'Maszyna', 'Zmiana', 'Operator', 'Bobina', 'Wykonano', 'Odpad'],
          history.bobina.map((e) => [
            date(e.date),
            e.machine,
            e.shift,
            e.employee,
            e.bobbin,
            e.produced,
            e.waste,
          ]),
          [30, 45, 20, 65, 57, 36, 20],
        );
        table(
          'Historia Pakowania',
          ['Data', 'Pracownik', 'Zmiana', 'Spakowano', 'Braki rolek', 'Odpad kart.'],
          history.packing.map((e) => [
            date(e.date),
            e.employee,
            e.shift,
            e.packed,
            e.shortage,
            e.cartonWaste,
          ]),
          [40, 65, 30, 50, 45, 43],
        );
        table(
          'Korekty etapów',
          ['Data', 'Etap', 'Pole', 'Różnica', 'Powód'],
          history.corrections.map((e) => [
            date(e.date),
            e.stage,
            e.field || 'szt.',
            e.delta,
            e.reason,
          ]),
          [35, 45, 50, 35, 108],
        );
      }
      for (let p = 1; p <= doc.getNumberOfPages(); p++) {
        doc.setPage(p);
        doc.setDrawColor(...line);
        doc.line(M, H - 10, W - M, H - 10);
        set(6, muted);
        doc.text(String(state.config.footer || 'Raport wewnętrzny · Klejenie'), M, H - 5);
        doc.text(`${p} / ${doc.getNumberOfPages()}`, W - M, H - 5, { align: 'right' });
      }
      const name = `raport-${full ? 'pelny-zlecenia' : 'klejenie'}-${range.from}-${range.to}.pdf`;
      doc.save(name);
      status(`Pobrano raport PDF: ${name}.`);
    } catch (error) {
      status(error?.message || 'Nie udało się przygotować raportu PDF.');
    }
  }
  function download(data, name, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  root.onchange = (e) => {
    if (e.target.matches('#glue-from')) viewFrom = e.target.value || '0000-01-01';
    if (e.target.matches('#glue-to')) viewTo = e.target.value || '9999-12-31';
    if (e.target.matches('#glue-from,#glue-to')) draw();
  };
  draw();
  installProductionRefresh(
    root,
    'klejenie',
    async (safe) => {
      await load();
      if (!safe()) return false;
      draw();
    },
    () => saving,
  );
}
