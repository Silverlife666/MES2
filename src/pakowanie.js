import { installProductionRefresh } from './auto-refresh.js?v=mes2-50';
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=mes2-50';
import { sharedSession } from './shared-session.js?v=mes2-50';
import { loadVendorAsset } from './vendor-assets.js?v=mes2-50';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const id = () =>
  globalThis.crypto?.randomUUID?.() || `p-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const nfmt = (n) => (Number(n) || 0).toLocaleString('pl-PL');
const defaults = {
  entries: [],
  corrections: [],
  log: [],
  config: {
    employees: ['Operator'],
    shift: '1',
    people: 1,
    shiftH: 8,
    normDef: 0,
    norms: {},
    suspPct: 60,
    reasons: ['Uszkodzony kartonik', 'Błąd pakowania', 'Inne'],
    company: '',
    footer: '',
    pdfHistory: true,
    idleMin: 30,
  },
  glued: {},
};

async function legacyPackingId(source) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode('mes2-packing-legacy:' + source),
    ),
  ).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 80;
  bytes[8] = (bytes[8] & 63) | 128;
  const h = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return (
    h.slice(0, 8) +
    '-' +
    h.slice(8, 12) +
    '-' +
    h.slice(12, 16) +
    '-' +
    h.slice(16, 20) +
    '-' +
    h.slice(20)
  );
}
export async function mountPakowanie(container) {
  const client = sharedSession.client,
    role = sharedSession.member?.role,
    can = (key) => role === 'admin' || sharedSession.permissions.has(key);
  let state,
    bobina = { orders: [], entries: [] },
    tab = 'orders',
    selectedOrderId = '',
    saving = false;
  async function load() {
    const snap = await client.request('rpc/mes2_packing_snapshot', { method: 'POST', body: {} });
    const plans = can('pakowanie.orders.view')
      ? await client.request('rpc/mes2_packing_plan', { method: 'POST', body: {} })
      : {};
    bobina = {
      plans,
      orders: snap.orders || [],
      entries: (snap.orders || []).map((o) => ({
        orderId: o.id,
        produced: o.produced,
        paper: o.paper,
      })),
    };
    state = {
      ...structuredClone(defaults),
      entries: snap.entries || [],
      corrections: snap.corrections || [],
      log: snap.log || [],
      balances: snap.balances || {},
      importIds: snap.importIds || [],
      config: { ...defaults.config, ...snap.config },
    };
    if (
      !state.config.employees?.length ||
      (state.config.employees.length === 1 && state.config.employees[0] === 'Operator')
    )
      state.config.employees = [sharedSession.member?.email || 'Operator'];
  }
  container.innerHTML = '<section class="panel">Wczytywanie Pakowania…</section>';
  try {
    await load();
  } catch (e) {
    container.innerHTML =
      '<section class="panel"><p role="alert">' + esc(e.message) + '</p></section>';
    return;
  }
  const canEdit = () => can('pakowanie.entry.add');
  function commit(next, action = 'Zmieniono dane pakowania') {
    if (saving) {
      status('Poczekaj na zapis poprzedniej operacji.');
      return false;
    }
    const changes = [],
      before = state;
    for (const e of next.entries) {
      const old = before.entries.find((x) => x.id === e.id);
      if (!old) changes.push({ op: 'entry.insert', data: e });
      else if (JSON.stringify(old) !== JSON.stringify(e))
        changes.push({ op: 'entry.update', data: e });
    }
    for (const e of before.entries)
      if (!next.entries.some((x) => x.id === e.id))
        changes.push({ op: 'entry.delete', data: { id: e.id, orderId: e.orderId } });
    for (const c of next.corrections)
      if (!before.corrections.some((x) => x.id === c.id))
        changes.push({ op: 'correction.insert', data: c });
    if (JSON.stringify(next.config) !== JSON.stringify(before.config))
      changes.push({ op: 'config.save', data: next.config });
    if (!changes.length) return false;
    const balances = structuredClone(before.balances || {});
    const apply = (order, field, n) => {
      const v = balances[order] || { packed: 0, shortage: 0 };
      v[field] = (Number(v[field]) || 0) + n;
      balances[order] = v;
    };
    for (const e of before.entries)
      for (const f of ['packed', 'shortage']) apply(e.orderId, f, -(Number(e[f]) || 0));
    for (const e of next.entries)
      for (const f of ['packed', 'shortage']) apply(e.orderId, f, Number(e[f]) || 0);
    for (const c of next.corrections)
      if (!before.corrections.some((x) => x.id === c.id))
        apply(c.orderId, c.field, Number(c.delta) || 0);
    state = { ...next, balances };
    saving = true;
    (async () => {
      try {
        await client.request('rpc/mes2_packing_apply', {
          method: 'POST',
          body: { p_changes: changes },
        });
        await load();
        saving = false;
        if (container.isConnected) {
          draw();
          status('');
        }
      } catch (e) {
        try {
          await load();
        } catch {
          state = before;
        }
        saving = false;
        if (container.isConnected) {
          draw();
          status('Zapis nie powiódł się: ' + e.message);
        }
      }
    })();
    return true;
  }
  function status(message) {
    const el = container.querySelector('#packing-status');
    if (el) el.textContent = message;
  }
  function model() {
    return bobina.orders.map((o) => {
      const bal = state.balances?.[o.id] || {},
        produced = Number(o.produced) || 0,
        packed = Number(bal.packed) || 0,
        shortage = Number(bal.shortage) || 0,
        glued = Number(o.glued) || 0;
      return {
        ...o,
        id: String(o.id),
        produced,
        packed,
        shortage,
        glued,
        wip1: Math.max(0, produced - packed - shortage),
        wip2: packed - glued,
      };
    });
  }
  const orderKey = (value) =>
    String(value || '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLocaleLowerCase('pl');
  function importData(parsed) {
    if (parsed?.format === 'emburn-mes-2-demo-pakowanie') {
      const d = parsed.data;
      if (!Array.isArray(d?.entries) || !Array.isArray(d?.corrections))
        throw Error('Plik 2.0 jest niekompletny.');
      return { ...defaults, ...d, config: { ...defaults.config, ...d.config } };
    }
    if (
      parsed?.format !== 'system-produkcji/pakowanie' &&
      !(Array.isArray(parsed?.entries) && parsed?.cfg)
    )
      throw Error('Wybierz eksport Pakowania 1.0 lub kopię 2.0.');
    const d = parsed.data || parsed,
      s = d.settings || d.cfg || {},
      entries = [],
      corrections = [];
    if (!Array.isArray(d.entries)) throw Error('Brak listy wpisów.');
    for (const [i, e] of d.entries.entries()) {
      const orderName = String(e.src_order || e.order || e.orderName || '').trim();
      const matches = bobina.orders.filter((o) => orderKey(o.name) === orderKey(orderName));
      if (matches.length !== 1)
        throw Error('Nie można jednoznacznie przypisać zlecenia Bobiny: ' + orderName);
      const id = String(e.uid || e.id || 'legacy-pack-' + i),
        orderId = matches[0].id;
      if (e.kind === 'corr') {
        const field = { packed: 'packed', waste: 'shortage', shortage: 'shortage' }[e.corr_field];
        if (!field) throw Error('Nieobsługiwane pole korekty: ' + String(e.corr_field));
        const delta = Number(e.corr_cnt) - Number(e.corr_sys);
        if (!Number.isSafeInteger(delta)) throw Error('Nieprawidłowa korekta: ' + orderName);
        if (delta)
          corrections.push({
            id,
            orderId,
            field,
            delta,
            date: String(e.date || ''),
            reason: String(e.corr_reason || 'Korekta z Pakowania 1.0'),
            note: String(e.notes || ''),
          });
        continue;
      }
      entries.push({
        id,
        orderId,
        orderName,
        date: String(e.date || ''),
        shift: String(e.shift || s.default_shift || '1'),
        employees: Array.isArray(e.employees)
          ? e.employees.map(String)
          : [String(e.employee || 'Operator')],
        people: Number(e.people) || 1,
        hours: Number(e.hours) || Number(s.shift_hours) || 8,
        down: Number(e.down) || 0,
        packed: Number(e.packed) || 0,
        shortage: Number(e.waste ?? e.shortage) || 0,
        cartonWaste: Number(e.waste_cartons ?? e.cartonWaste) || 0,
        reason: String(e.waste_reason || ''),
        notes: String(e.notes || ''),
      });
    }
    const config = {
      ...defaults.config,
      employees: Array.isArray(s.employees) ? s.employees : defaults.config.employees,
      shift: String(s.default_shift || '1'),
      people: Number(s.default_people) || 1,
      shiftH: Number(s.shift_hours) || 8,
      normDef: Number(s.norm_default) || 0,
      norms: s.norms || {},
      reasons: s.waste_reasons || [],
      company: String(s.company || ''),
      footer: String(s.report_footer || ''),
      pdfHistory: s.pdf_history !== 'NIE',
      idleMin: Number(s.idle_min) || 0,
    };
    return { entries, corrections, config };
  }
  function getTabs() {
    const tabs = [
      ['orders', 'Zlecenia', can('pakowanie.orders.view')],
      ['plan', 'Plan produkcji', can('pakowanie.orders.view')],
      ['entry', 'Pakowanie', true],
      ['summary', 'Podsumowanie', can('pakowanie.summary.view')],
      ['reports', 'Raporty', can('pakowanie.reports.view')],
      ['waste', 'Odpad', can('pakowanie.waste.view')],
      [
        'corrections',
        'Korekty',
        can('pakowanie.corrections.view') || can('pakowanie.corrections.add'),
      ],
      ['config', 'Konfiguracja', can('pakowanie.config.view') || can('pakowanie.config.manage')],
      ['data', 'Import / eksport', can('pakowanie.data.import_export')],
      ['log', 'Log', can('pakowanie.log.view')],
    ];
    return tabs.filter((x) => x[2]).map(([a, b]) => [a, b]);
  }
  function draw() {
    const orders = model(),
      employees = state.config.employees || ['Operator'],
      reasons = state.config.reasons || [],
      tabs = getTabs(),
      sum = state.entries.reduce((a, e) => a + (Number(e.packed) || 0), 0),
      waste = state.entries.reduce((a, e) => a + (Number(e.cartonWaste) || 0), 0),
      wip1 = orders.reduce((a, o) => a + o.wip1, 0),
      wip2 = orders.reduce((a, o) => a + o.wip2, 0);
    if (!tabs.some(([key]) => key === tab)) tab = tabs[0][0];
    container.innerHTML = `${moduleHeading('Pakowanie', 2, 'Rejestruj pakowanie, kontroluj bufory WIP i analizuj wydajność. Wpisy zapisują się w bazie firmowej.')}
      <section class="production-metrics"><div class="packing-kpis"><div><small>Spakowano</small><b>${nfmt(sum)} szt.</b></div><div><small>WIP 1 · do pakowania</small><b>${nfmt(wip1)} szt.</b></div><div><small>WIP 2 · do klejenia</small><b>${nfmt(wip2)} szt.</b></div><div><small>Odpad kartoników</small><b>${nfmt(waste)} szt.</b></div></div></section>
      <nav class="online-tabs" aria-label="Sekcje Pakowania">${tabs.map(([k, t]) => `<button type="button" class="online-tab" data-packing-tab="${k}" aria-selected="${tab === k}">${t}</button>`).join('')}</nav><div id="packing-status" class="packing-status" role="status"></div><main class="packing-content">${panelMarkup()}</main>`;

    bindModuleLogout(container);
    container.querySelectorAll('[data-packing-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        tab = b.dataset.packingTab;
        draw();
      }),
    );
    bind();
  }
  function panelMarkup() {
    const orders = model(),
      cfg = state.config,
      employees = [...new Set(state.entries.flatMap((e) => e.employees || []))],
      reasons = cfg.reasons || [],
      dates = (id1, id2) =>
        `<div class="online-form-grid"><label>Od<input type="date" id="${id1}" value="${today().slice(0, 8)}01"></label><label>Do<input type="date" id="${id2}" value="${today()}"></label></div>`;
    if (tab === 'plan') {
      const queue = [],
        seen = new Set();
      for (const [machine, ids] of Object.entries(bobina.plans || {}))
        for (const id of Array.isArray(ids) ? ids : []) {
          const order = orders.find((o) => o.id === id);
          if (order && order.wip1 > 0 && !seen.has(id)) {
            queue.push({ ...order, machine });
            seen.add(id);
          }
        }
      for (const order of orders)
        if (order.wip1 > 0 && !seen.has(order.id)) queue.push({ ...order, machine: '—' });
      return `<section class="panel online-panel"><div class="online-section-head"><div><h2>Plan produkcji</h2><p>Kolejność z Bobiny dla zleceń oczekujących na pakowanie. Plan zmienisz w Bobinie.</p></div></div><div class="packing-table-wrap"><table><thead><tr><th>#</th><th>Zlecenie</th><th>Maszyna Bobiny</th><th>Do spakowania · WIP 1</th></tr></thead><tbody>${queue.map((o, i) => `<tr><td>${i + 1}</td><td>${esc(o.name)}</td><td>${esc(o.machine)}</td><td>${nfmt(o.wip1)}</td></tr>`).join('') || '<tr><td colspan="4">Brak zleceń do pakowania.</td></tr>'}</tbody></table></div></section>`;
    }
    if (tab === 'entry')
      return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">KOLEJKA · WIP 1</span><h2>Do spakowania</h2><p>Kolejka pokazuje wyłącznie ilość pozostałą po produkcji, pakowaniu i brakach rolek.</p></div><label>Szukaj zlecenia<input id="queue-search" placeholder="Numer lub nazwa"></label></div>${queueTable(orders.filter((o) => o.wip1 > 0))}</section><section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">REJESTR PRODUKCJI</span><h2>Nowy wpis pakowania</h2><p>Zapisany wpis aktualizuje wspólne WIP.</p></div></div>${
        canEdit() && orders.length
          ? `<form id="pack-form" class="demo-form"><div class="online-form-grid"><label>Zlecenie<select name="orderId" required><option value="">Wybierz zlecenie…</option>${orders
              .filter((o) => o.wip1 > 0)
              .map(
                (o) => `<option value="${esc(o.id)}">${esc(o.name)} · WIP ${nfmt(o.wip1)}</option>`,
              )
              .join(
                '',
              )}</select></label><label>Data<input name="date" type="date" value="${today()}" required></label><label>Zmiana<select name="shift"><option ${cfg.shift === '1' ? 'selected' : ''}>1</option><option ${cfg.shift === '2' ? 'selected' : ''}>2</option><option ${cfg.shift === '3' ? 'selected' : ''}>3</option></select></label><label>Pracownik<input value="${esc(sharedSession.member?.email || 'Zalogowane konto')}" readonly></label><label>Czas pracy [h]<input name="hours" type="number" min="0" max="16" step="0.25" value="${Number(cfg.shiftH) || 8}" required></label><label>Przestój [min]<input name="down" type="number" min="0" value="0"></label><label>Spakowano [szt.]<input name="packed" type="number" min="0" step="1" required></label><label>Braki rolek [szt.]<input name="shortage" type="number" min="0" step="1" value="0"></label><label>Odpad kartoników [szt.]<input name="cartonWaste" type="number" min="0" step="1" value="0"></label><label>Przyczyna odpadu<select name="reason"><option value="">Wybierz…</option>${reasons.map((x) => `<option>${esc(x)}</option>`).join('')}<option>Inne</option></select></label><label class="packing-wide">Uwagi<textarea name="notes" rows="2"></textarea></label></div><button class="button" type="submit">Dodaj wpis pakowania i przekaż do Klejenia (WIP 2)</button></form>`
          : canEdit()
            ? `<div class="empty-state"><h3>Brak zleceń Bobiny</h3><p>Dodaj zlecenie i wpis produkcyjny w Bobinie. Pakowanie pokaże je tutaj w trybie tylko do odczytu.</p><a class="button" href="#/modul/bobina">Otwórz Bobinę</a></div>`
            : ''
      }<div class="packing-history"><h3>Historia pakowania</h3><div class="online-form-grid"><label>Szukaj wpisu<input id="history-search" placeholder="Zlecenie, osoba lub uwagi"></label><label>Zlecenie<select id="history-order"><option value="">Wszystkie zlecenia</option>${orders.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label><label>Pracownik<select id="history-employee"><option value="">Wszyscy</option>${employees.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label><label>Od<input id="history-from" type="date"></label><label>Do<input id="history-to" type="date"></label></div><button type="button" class="button button-secondary" data-action="clear-history-filter">Wyczyść filtry</button><div id="history-table">${entriesTable(state.entries)}</div></div></section>`;
    if (tab === 'orders')
      return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">ZLECENIA · BOBINA → PAKOWANIE → KLEJENIE</span><h2>Postęp zleceń</h2><p>Zlecenia i wykonanie z Etapu 1 pochodzą z Bobiny.</p></div></div><div class="online-form-grid"><label>Pokaż<select id="orders-filter"><option value="">Wszystkie</option><option value="pack">Do spakowania</option><option value="done">Bez WIP 1</option></select></label><label>Szukaj zlecenia<input id="orders-search" placeholder="Numer lub nazwa"></label></div>${orderTable(orders)}</section>`;
    if (tab === 'wip')
      return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">BUFORY MIĘDZY ETAPAMI</span><h2>Bufory WIP</h2><p>Saldo materiału oczekującego na następny etap, osobno dla każdego zlecenia.</p></div></div><div class="packing-kpis"><div><small>WIP 1 · czeka na pakowanie</small><b>${nfmt(wipTotal(orders, 'wip1'))} szt.</b></div><div><small>WIP 2 · czeka na klejenie</small><b>${nfmt(wipTotal(orders, 'wip2'))} szt.</b></div></div><p class="panel-note">WIP 1 = wykonano na Bobinie − spakowano − braki rolek. WIP 2 = spakowano − wykonano w Klejeniu; saldo pobierane jest z Etapu 3.</p>${orderTable(orders)}</section>`;
    if (tab === 'summary')
      return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">WYNIKI</span><h2>Podsumowanie pakowania</h2><p>Zestawienie ilości, odpadów i wydajności dla wybranego okresu.</p></div></div>${dates('sum-from', 'sum-to')}<div id="summary-results">${summaryMarkup()}</div></section>`;
    if (tab === 'reports')
      return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">RAPORTY · ETAP 2</span><h2>Raporty pakowania</h2><p>Raport PDF i eksport danych z wybranego okresu. Zakres nie zmienia filtrów zakładki Podsumowanie.</p></div></div><div class="online-form-grid"><label>Zlecenia<select id="report-order"><option value="">Wszystkie zlecenia</option>${orders.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label><label>Okres<select id="report-period"><option value="custom">Własny zakres dat</option><option value="w0">Bieżący tydzień</option><option value="w1">Poprzedni tydzień</option><option value="m0">Bieżący miesiąc</option><option value="m1">Poprzedni miesiąc</option><option value="q0">Bieżący kwartał</option><option value="q1">Poprzedni kwartał</option><option value="all">Cały okres</option></select></label><label>Układ raportu<select id="report-layout"><option value="split">Osobna sekcja dla każdego zlecenia</option><option value="sum">Zbiorczy · wszystkie zlecenia</option></select></label><label>Od<input type="date" id="report-from" value="${today().slice(0, 8)}01"></label><label>Do<input type="date" id="report-to" value="${today()}"></label></div><div class="packing-export-actions"><button class="button" data-action="pdf">Pobierz plik PDF</button><button class="button button-secondary" data-action="xlsx">Excel (.xlsx)</button><button class="button button-secondary" data-action="ods">ODS</button><button class="button button-secondary" data-action="report-csv">CSV</button><button class="button button-secondary" data-action="xml">XML</button></div><div class="panel-note">PDF jest pobierany jako plik .pdf (bez okna drukowania). Zawiera podsumowanie zmian i dni pracy, postęp zleceń, pakowaczy, rozbicie tygodniowe/miesięczne/kwartalne, zestawienie dzienne, korekty i historię wpisów.</div></section>`;
    if (tab === 'waste')
      return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">JAKOŚĆ</span><h2>Odpad wg przyczyn</h2></div></div>${dates('waste-from', 'waste-to')}<div id="waste-results">${wasteMarkup()}</div><button class="button button-secondary" data-action="waste-csv">Eksport CSV</button></section>`;
    if (tab === 'corrections')
      return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">KONTROLA DANYCH</span><h2>Korekty pakowania</h2><p>Korekty mają osobny dziennik i wpływają na saldo WIP.</p></div></div>${can('pakowanie.corrections.add') ? `<form id="corr-form" class="demo-form"><div class="online-form-grid"><label>Zlecenie<select name="orderId" required>${orders.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label><label>Pole<select name="field"><option value="packed">Spakowano</option><option value="shortage">Braki rolek</option></select></label><label>Zmiana ilości (+ / −)<input name="delta" type="number" step="1" required></label><label>Powód<input name="reason" required></label><label class="packing-wide">Uwagi<input name="note"></label></div><button class="button">Dodaj korektę</button></form>` : ''}${correctionsTable()}</section>`;
    if (tab === 'config')
      return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">USTAWIENIA</span><h2>Konfiguracja Pakowania</h2><p>Ustawienia współdzielone w bazie firmowej.</p></div></div><form id="config-form" class="demo-form"><div class="online-form-grid"><label>Domyślna zmiana<select name="shift"><option ${cfg.shift === '1' ? 'selected' : ''}>1</option><option ${cfg.shift === '2' ? 'selected' : ''}>2</option><option ${cfg.shift === '3' ? 'selected' : ''}>3</option></select></label><label>Zmiana [h]<input name="shiftH" type="number" min="1" max="16" step="0.25" value="${Number(cfg.shiftH) || 8}"></label><label>Norma domyślna [szt./os·h]<input name="normDef" type="number" min="0" value="${Number(cfg.normDef) || 0}"></label><label>Normy wg papieru<input name="norms" placeholder="Papier A=120, Papier B=160" value="${esc(
        Object.entries(cfg.norms || {})
          .map(([k, v]) => `${k}=${v}`)
          .join(', '),
      )}"></label><label>Próg „do sprawdzenia” [% normy]<input name="suspPct" type="number" min="1" max="99" value="${Number(cfg.suspPct) || 60}"></label><label>Przyczyny odpadu (po przecinku)<input name="reasons" value="${esc((cfg.reasons || []).join(', '))}"></label><label>Nazwa firmy w raporcie<input name="company" value="${esc(cfg.company || '')}"></label><label>Stopka raportu<input name="footer" value="${esc(cfg.footer || '')}"></label><label>Historia wpisów w PDF<select name="pdfHistory"><option value="yes" ${cfg.pdfHistory !== false ? 'selected' : ''}>TAK</option><option value="no" ${cfg.pdfHistory === false ? 'selected' : ''}>NIE</option></select></label><label>Auto-wylogowanie [min]<input name="idleMin" type="number" min="0" value="${Number(cfg.idleMin) || 0}"></label></div><button class="button">Zapisz konfigurację lokalną</button></form><p class="panel-note">Konta i uprawnienia docelowo zarządza globalna Administracja systemu 2.0. Przełącznik roli powyżej służy wyłącznie demonstracji interfejsu.</p></section>`;
    if (tab === 'data')
      return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">KOPIA DANYCH</span><h2>Import / eksport</h2><p>Wczytaj kopię JSON Pakowania 1.0 lub 2.0 do bazy firmowej.</p></div></div><button class="button" data-action="export-json">Eksportuj JSON 2.0</button> <label class="button button-secondary">Importuj JSON<input data-import type="file" accept="application/json" hidden></label><p class="panel-note">Import wymaga powiązania ze zleceniami Bobiny. Jeśli w pliku są wpisy 1.0, kolumna „Spakowano” zostanie odtworzona z tych wpisów.</p></section>`;
    return `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">HISTORIA ZMIAN</span><h2>Dziennik Pakowania</h2></div></div><div class="online-form-grid"><label>Szukaj zdarzenia<input id="log-search" placeholder="Rola lub opis"></label><label>Od<input id="log-from" type="date"></label><label>Do<input id="log-to" type="date"></label></div><div class="packing-table-wrap"><table><thead><tr><th>Data</th><th>Rola</th><th>Zdarzenie</th></tr></thead><tbody>${
      (state.log || [])
        .slice()
        .reverse()
        .map(
          (x) =>
            `<tr data-date="${new Date(x.ts).toLocaleDateString('sv-SE')}"><td>${new Date(x.ts).toLocaleString('pl-PL')}</td><td>${esc(x.role)}</td><td>${esc(x.action)}</td></tr>`,
        )
        .join('') || '<tr><td colspan="3">Brak zdarzeń.</td></tr>'
    }</tbody></table></div></section>`;
  }
  function wipTotal(os, key) {
    return os.reduce((a, o) => a + o[key], 0);
  }
  function progressCell(done, target) {
    if (!(target > 0)) return '<small>Cel nieustawiony</small>';
    const pct = Math.min(100, Math.max(0, (done / target) * 100));
    return `<div class="packing-progress"><i style="width:${pct.toFixed(1)}%"></i></div><small>${nfmt(done)} / ${nfmt(target)} · ${pct.toFixed(1).replace('.', ',')}%</small>`;
  }
  function orderTable(os) {
    return `<div class="packing-table-wrap packing-orders-wrap"><table class="packing-queue-table"><thead><tr><th>Zlecenie</th><th>Cel</th><th>Rolsiarka · wykonano</th><th>Spakowano</th><th>Braki rolek</th><th>Do spakowania · WIP 1</th><th>Klejenie pobrało</th><th>WIP 2</th><th>Postęp pakowania</th><th>Status</th><th></th></tr></thead><tbody>${os.map((o) => `<tr><td data-label="Zlecenie">${esc(o.name)}</td><td data-label="Cel">${nfmt(o.target)}</td><td data-label="Rolsiarka · wykonano">${nfmt(o.produced)}</td><td data-label="Spakowano">${nfmt(o.packed)}</td><td data-label="Braki rolek">${nfmt(o.shortage)}</td><td data-label="Do spakowania · WIP 1"><strong>${nfmt(o.wip1)}</strong></td><td data-label="Klejenie pobrało">${nfmt(o.glued)}</td><td data-label="WIP 2">${nfmt(o.wip2)}</td><td data-label="Postęp pakowania">${progressPacked(o.packed, o.target || o.produced)}</td><td data-label="Status">${o.wip1 > 0 ? 'Do spakowania' : o.packed > 0 ? 'Spakowane na bieżąco' : 'Brak produkcji'}</td><td data-label="Akcja">${o.wip1 > 0 ? `<button type="button" class="button button-secondary" data-queue-select="${esc(o.id)}">Pakuj ▶</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="11">Brak zleceń Bobiny.</td></tr>'}</tbody></table></div>`;
  }
  function progressPacked(done, target) {
    if (!(target > 0)) return '<small>Cel nieustawiony</small>';
    const pct = Math.min(100, Math.max(0, (done / target) * 100));
    return `<div class="packing-progress is-packed"><i style="width:${pct.toFixed(1)}%"></i></div><small>${nfmt(done)} / ${nfmt(target)}</small>`;
  }
  function queueTable(os) {
    return `<div class="packing-table-wrap"><table id="packing-queue-table"><thead><tr><th>Zlecenie</th><th>Wykonano · Bobina</th><th>Już spakowano</th><th>Braki rolek</th><th>Pozostało do pakowania · WIP 1</th><th>Postęp pakowania</th><th></th></tr></thead><tbody>${os.map((o) => `<tr><td>${esc(o.name)}</td><td>${nfmt(o.produced)}</td><td>${nfmt(o.packed)}</td><td>${nfmt(o.shortage)}</td><td><strong>${nfmt(o.wip1)} szt.</strong></td><td>${progressPacked(o.packed, o.target || o.produced)}</td><td><button type="button" class="button button-secondary" data-queue-select="${esc(o.id)}">Pakuj ▶</button></td></tr>`).join('') || '<tr><td colspan="7">Brak zleceń oczekujących na pakowanie.</td></tr>'}</tbody></table></div>`;
  }
  function wipTable(os) {
    return `<div class="packing-table-wrap"><table><thead><tr><th>Zlecenie</th><th>WIP 1 · do pakowania</th><th>Obliczenie WIP 1</th><th>WIP 2 · do klejenia</th><th>Obliczenie WIP 2</th></tr></thead><tbody>${os.map((o) => `<tr><td>${esc(o.name)}</td><td><strong>${nfmt(o.wip1)} szt.</strong></td><td>${nfmt(o.produced)} − ${nfmt(o.packed)} − ${nfmt(o.shortage)}</td><td><strong>${nfmt(o.wip2)} szt.</strong></td><td>${nfmt(o.packed)} − ${nfmt(o.glued)} sklejonych</td></tr>`).join('') || '<tr><td colspan="5">Brak zleceń.</td></tr>'}</tbody></table></div>`;
  }
  function entriesTable(es) {
    const controls =
      can('pakowanie.entry.edit') || can('pakowanie.entry.delete') ? '<th>Operacje</th>' : '';
    return `<div class="packing-table-wrap"><table><thead><tr><th>Data</th><th>Zlecenie</th><th>Pakowacze</th><th>Zmiana</th><th>Spakowano</th><th>Braki</th><th>Odpad kartoników</th><th>Uwagi</th>${controls}</tr></thead><tbody>${
      es
        .slice()
        .reverse()
        .map(
          (e) =>
            `<tr><td>${esc(e.date)}</td><td>${esc(model().find((o) => o.id === e.orderId)?.name || e.orderName || '—')}</td><td>${esc((e.employees || []).join(', '))}</td><td>${esc(e.shift)}</td><td>${nfmt(e.packed)}</td><td>${nfmt(e.shortage)}</td><td>${nfmt(e.cartonWaste)}</td><td>${esc(e.notes)}</td>${can('pakowanie.entry.edit') || can('pakowanie.entry.delete') ? `<td><button class="button button-secondary" data-edit-entry="${esc(e.id)}" ${can('pakowanie.entry.edit') ? '' : 'hidden'}>Edytuj</button> <button class="button button-secondary" data-delete-entry="${esc(e.id)}" ${can('pakowanie.entry.delete') ? '' : 'hidden'}>Usuń</button></td>` : ''}</tr>`,
        )
        .join('') ||
      `<tr><td colspan="${can('pakowanie.entry.edit') || can('pakowanie.entry.delete') ? 9 : 8}">Brak wpisów pakowania.</td></tr>`
    }</tbody></table></div>`;
  }
  function dateFiltered(fromId, toId) {
    const from = container.querySelector('#' + fromId)?.value || today().slice(0, 8) + '01',
      to = container.querySelector('#' + toId)?.value || today();
    return state.entries.filter((e) => e.date >= from && e.date <= to);
  }
  function summaryMarkup(es = dateFiltered('sum-from', 'sum-to')) {
    const grouped = new Map(),
      emps = new Map(),
      rates = new Map(),
      orders = model();
    for (const e of es) {
      const order = orders.find((o) => o.id === e.orderId),
        name = order?.name || 'Nieznane';
      grouped.set(name, (grouped.get(name) || 0) + (Number(e.packed) || 0));
      const people = e.employees?.length || Number(e.people) || 1,
        netHours = Math.max(0, (Number(e.hours) || 0) - (Number(e.down) || 0) / 60),
        norm = Number(state.config.norms?.[order?.paper]) || Number(state.config.normDef) || 0;
      for (const p of e.employees || ['—']) {
        emps.set(p, (emps.get(p) || 0) + (Number(e.packed) || 0) / people);
        const x = rates.get(p) || { units: 0, hours: 0, norm };
        x.units += (Number(e.packed) || 0) / people;
        x.hours += netHours;
        x.norm = Math.max(x.norm, norm);
        rates.set(p, x);
      }
    }
    const packed = es.reduce((a, e) => a + (Number(e.packed) || 0), 0),
      waste = es.reduce((a, e) => a + (Number(e.cartonWaste) || 0), 0),
      peopleHours = es.reduce((a, e) => a + (Number(e.hours) || 0) * (Number(e.people) || 1), 0),
      rows = (map) =>
        [...map].map(([k, v]) => `<tr><td>${esc(k)}</td><td>${nfmt(v)}</td></tr>`).join('') ||
        '<tr><td colspan="2">Brak danych w wybranym okresie.</td></tr>',
      rateRows =
        [...rates]
          .map(([person, x]) => {
            const rate = x.hours ? x.units / x.hours : 0,
              flag = x.norm > 0 && rate < (x.norm * (Number(state.config.suspPct) || 60)) / 100;
            return `<tr><td>${esc(person)}</td><td>${rate.toFixed(1).replace('.', ',')}</td><td>${x.norm ? nfmt(x.norm) : '—'}</td><td>${flag ? '<strong class="packing-alert">Do sprawdzenia</strong>' : 'OK'}</td></tr>`;
          })
          .join('') || '<tr><td colspan="4">Brak danych w wybranym okresie.</td></tr>';
    return `<div class="packing-kpis"><div><small>Spakowano</small><b>${nfmt(packed)} szt.</b></div><div><small>Odpad kartoników</small><b>${nfmt(waste)} szt.</b></div><div><small>Wpisy</small><b>${nfmt(es.length)}</b></div><div><small>Wydajność łączna</small><b>${peopleHours ? (packed / peopleHours).toFixed(1).replace('.', ',') : '—'} szt./os·h</b></div></div><div class="packing-summary-grid"><div><h3>Wg zleceń</h3><div class="packing-table-wrap"><table><thead><tr><th>Zlecenie</th><th>Spakowano [szt.]</th></tr></thead><tbody>${rows(grouped)}</tbody></table></div></div><div><h3>Wg pracowników</h3><div class="packing-table-wrap"><table><thead><tr><th>Pakowacz</th><th>Udział [szt.]</th></tr></thead><tbody>${rows(emps)}</tbody></table></div></div></div><h3>Wydajność względem normy</h3><div class="packing-table-wrap"><table><thead><tr><th>Pakowacz</th><th>Tempo [szt./os·h]</th><th>Norma [szt./os·h]</th><th>Status</th></tr></thead><tbody>${rateRows}</tbody></table></div><h3>Historia wpisów</h3>${entriesTable(es)}`;
  }
  function wasteMarkup(es = dateFiltered('waste-from', 'waste-to')) {
    const m = new Map();
    for (const e of es) {
      const k = e.reason || 'Bez podanej przyczyny';
      m.set(k, (m.get(k) || 0) + (Number(e.cartonWaste) || 0));
    }
    return `<div class="packing-table-wrap"><table><thead><tr><th>Przyczyna</th><th>Odpad [szt.]</th></tr></thead><tbody>${[...m].map(([k, v]) => `<tr><td>${esc(k)}</td><td>${nfmt(v)}</td></tr>`).join('') || '<tr><td colspan="2">Brak odpadu w tym okresie.</td></tr>'}</tbody></table></div>`;
  }
  function correctionsTable() {
    return `<h3>Historia korekt</h3><div class="packing-table-wrap"><table><thead><tr><th>Data</th><th>Zlecenie</th><th>Pole</th><th>Korekta</th><th>Powód</th><th>Uwagi</th></tr></thead><tbody>${
      (state.corrections || [])
        .slice()
        .reverse()
        .map(
          (c) =>
            `<tr><td>${esc(c.date)}</td><td>${esc(model().find((o) => o.id === c.orderId)?.name || '')}</td><td>${c.field === 'packed' ? 'Spakowano' : 'Braki rolek'}</td><td>${c.delta > 0 ? '+' : ''}${nfmt(c.delta)}</td><td>${esc(c.reason)}</td><td>${esc(c.note)}</td></tr>`,
        )
        .join('') || '<tr><td colspan="6">Brak korekt.</td></tr>'
    }</tbody></table></div>`;
  }
  function editEntry(entryId) {
    if (!can('pakowanie.entry.edit')) return;
    const old = state.entries.find((x) => x.id === entryId);
    if (!old) return;
    const packed = prompt('Spakowano [szt.]:', String(old.packed)),
      shortage = prompt('Braki rolek [szt.]:', String(old.shortage)),
      cartonWaste = prompt('Odpad kartoników [szt.]:', String(old.cartonWaste));
    if (packed === null || shortage === null || cartonWaste === null) return;
    const values = [packed, shortage, cartonWaste].map(Number);
    if (values.some((x) => !Number.isInteger(x) || x < 0)) {
      status('Wartości muszą być nieujemnymi liczbami całkowitymi.');
      return;
    }
    const order = model().find((o) => o.id === old.orderId),
      other = state.entries
        .filter((x) => x.orderId === old.orderId && x.id !== old.id)
        .reduce((a, x) => a + (Number(x.packed) || 0) + (Number(x.shortage) || 0), 0);
    if (order && other + values[0] + values[1] > order.produced) {
      status('Edycja przekracza ilość wyprodukowaną na Bobinie.');
      return;
    }
    const entries = state.entries.map((x) =>
      x.id === old.id
        ? { ...x, packed: values[0], shortage: values[1], cartonWaste: values[2] }
        : { ...x },
    );
    if (commit({ ...state, entries }, 'Edytowano wpis pakowania')) draw();
  }
  function deleteEntry(entryId) {
    if (!can('pakowanie.entry.delete')) return;
    if (
      commit(
        { ...state, entries: state.entries.filter((x) => x.id !== entryId) },
        'Usunięto wpis pakowania',
      )
    )
      draw();
  }
  function bind() {
    const pf = container.querySelector('#pack-form');
    pf?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!canEdit()) return;
      const f = new FormData(pf),
        packed = Number(f.get('packed')),
        shortage = Number(f.get('shortage')),
        cartonWaste = Number(f.get('cartonWaste')),
        orderId = String(f.get('orderId')),
        order = model().find((o) => o.id === orderId),
        people = 1,
        hours = Number(f.get('hours')),
        down = Number(f.get('down')),
        employees = [sharedSession.member?.email].filter(Boolean);
      if (
        !order ||
        !f.get('date') ||
        [packed, shortage, cartonWaste, people, hours, down].some(
          (x) => !Number.isFinite(x) || x < 0,
        ) ||
        !Number.isInteger(packed) ||
        !Number.isInteger(shortage) ||
        !Number.isInteger(cartonWaste) ||
        employees.length !== 1 ||
        hours > 16 ||
        down > hours * 60
      ) {
        status('Sprawdź dane wpisu i zalogowane konto.');
        return;
      }
      if (packed + shortage > order.wip1) {
        status(`Wpis przekracza dostępny WIP 1 (${nfmt(order.wip1)} szt.).`);
        return;
      }
      const entry = {
        id: id(),
        orderId,
        date: String(f.get('date')),
        shift: String(f.get('shift')),
        employees,
        people,
        hours,
        down,
        packed,
        shortage,
        cartonWaste,
        reason: String(f.get('reason') || ''),
        notes: String(f.get('notes') || ''),
      };
      if (commit({ ...state, entries: [...state.entries, entry] }, 'Dodano wpis pakowania')) {
        draw();
        status('Zapisywanie wpisu pakowania…');
      }
    });
    const queueSearch = container.querySelector('#queue-search');
    queueSearch?.addEventListener('input', () => {
      const q = queueSearch.value.toLocaleLowerCase('pl');
      container
        .querySelectorAll('#packing-queue-table tbody tr')
        .forEach((row) => (row.hidden = !row.textContent.toLocaleLowerCase('pl').includes(q)));
    });
    container.querySelectorAll('[data-queue-select]').forEach((button) =>
      button.addEventListener('click', () => {
        selectedOrderId = button.dataset.queueSelect;
        let select = container.querySelector('#pack-form [name=orderId]');
        if (!select) {
          tab = 'entry';
          draw();
          select = container.querySelector('#pack-form [name=orderId]');
        }
        if (select) {
          select.value = selectedOrderId;
          container
            .querySelector('#pack-form')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          select.focus({ preventScroll: true });
        }
      }),
    );
    const filterOrders = () => {
      const q = (container.querySelector('#orders-search')?.value || '').toLocaleLowerCase('pl'),
        f = container.querySelector('#orders-filter')?.value || '';
      container.querySelectorAll('.packing-queue-table tbody tr').forEach((row) => {
        const hasWip = Number(String(row.cells[5]?.textContent || '').replace(/\D/g, '')) > 0;
        row.hidden =
          !row.textContent.toLocaleLowerCase('pl').includes(q) ||
          (f === 'pack' && !hasWip) ||
          (f === 'done' && hasWip);
      });
    };
    container.querySelector('#orders-search')?.addEventListener('input', filterOrders);
    container.querySelector('#orders-filter')?.addEventListener('change', filterOrders);
    const updateHistory = () => {
      const q = (container.querySelector('#history-search')?.value || '').toLocaleLowerCase('pl'),
        o = container.querySelector('#history-order')?.value || '',
        person = container.querySelector('#history-employee')?.value || '',
        from = container.querySelector('#history-from')?.value || '',
        to = container.querySelector('#history-to')?.value || '',
        list = state.entries.filter(
          (x) =>
            (!o || x.orderId === o) &&
            (!person || (x.employees || []).includes(person)) &&
            (!from || x.date >= from) &&
            (!to || x.date <= to) &&
            (!q ||
              [
                x.notes,
                x.reason,
                model().find((y) => y.id === x.orderId)?.name,
                ...(x.employees || []),
              ]
                .join(' ')
                .toLocaleLowerCase('pl')
                .includes(q)),
        );
      const box = container.querySelector('#history-table');
      if (box) box.innerHTML = entriesTable(list);
      box
        ?.querySelectorAll('[data-edit-entry]')
        .forEach((b) => b.addEventListener('click', () => editEntry(b.dataset.editEntry)));
      box
        ?.querySelectorAll('[data-delete-entry]')
        .forEach((b) => b.addEventListener('click', () => deleteEntry(b.dataset.deleteEntry)));
    };
    for (const field of container.querySelectorAll(
      '#history-search,#history-order,#history-employee,#history-from,#history-to',
    ))
      field.addEventListener(field.id === 'history-search' ? 'input' : 'change', updateHistory);
    container
      .querySelector('[data-action="clear-history-filter"]')
      ?.addEventListener('click', () => {
        for (const field of container.querySelectorAll(
          '#history-search,#history-order,#history-employee,#history-from,#history-to',
        ))
          field.value = '';
        updateHistory();
      });
    const filterLog = () => {
      const q = (container.querySelector('#log-search')?.value || '').toLocaleLowerCase('pl'),
        from = container.querySelector('#log-from')?.value || '',
        to = container.querySelector('#log-to')?.value || '';
      container.querySelectorAll('.packing-table-wrap tr[data-date]').forEach((row) => {
        const date = row.dataset.date;
        row.hidden =
          !row.textContent.toLocaleLowerCase('pl').includes(q) ||
          (from && date < from) ||
          (to && date > to);
      });
    };
    for (const field of container.querySelectorAll('#log-search,#log-from,#log-to'))
      field.addEventListener(field.id === 'log-search' ? 'input' : 'change', filterLog);
    container.querySelector('#corr-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!can('pakowanie.corrections.add')) return;
      const f = new FormData(e.currentTarget),
        c = {
          id: id(),
          date: today(),
          orderId: String(f.get('orderId')),
          field: String(f.get('field')),
          delta: Number(f.get('delta')),
          reason: String(f.get('reason')).trim(),
          note: String(f.get('note') || ''),
        },
        order = model().find((o) => o.id === c.orderId);
      if (!order || !Number.isInteger(c.delta) || !c.delta || !c.reason) {
        status('Sprawdź dane korekty.');
        return;
      }
      if (order[c.field] + c.delta < 0 || c.delta > order.wip1) {
        status('Korekta przekroczyłaby dostępne saldo.');
        return;
      }
      if (commit({ ...state, corrections: [...state.corrections, c] }, 'Dodano korektę')) draw();
    });
    container.querySelector('#config-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget),
        norms = Object.fromEntries(
          String(f.get('norms') || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
            .map((x) => {
              const [k, v] = x.split('=');
              return [String(k || '').trim(), Number(v) || 0];
            })
            .filter(([k, v]) => k && v > 0),
        ),
        config = {
          ...state.config,
          shift: String(f.get('shift')),
          shiftH: Number(f.get('shiftH')) || 8,
          normDef: Number(f.get('normDef')) || 0,
          norms,
          suspPct: Number(f.get('suspPct')) || 60,
          reasons: String(f.get('reasons'))
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
          company: String(f.get('company')),
          footer: String(f.get('footer')),
          pdfHistory: String(f.get('pdfHistory')) !== 'no',
          idleMin: Number(f.get('idleMin')) || 0,
        };
      if (
        can('pakowanie.config.manage') &&
        commit({ ...state, config }, 'Zmieniono konfigurację')
      ) {
        draw();
        status('Zapisywanie konfiguracji…');
      }
    });
    for (const input of container.querySelectorAll('#sum-from,#sum-to'))
      input.addEventListener('change', () => {
        container.querySelector('#summary-results').innerHTML = summaryMarkup();
      });
    for (const input of container.querySelectorAll('#waste-from,#waste-to'))
      input.addEventListener('change', () => {
        container.querySelector('#waste-results').innerHTML = wasteMarkup();
      });
    container
      .querySelectorAll('[data-edit-entry]')
      .forEach((b) => b.addEventListener('click', () => editEntry(b.dataset.editEntry)));
    container
      .querySelectorAll('[data-delete-entry]')
      .forEach((b) => b.addEventListener('click', () => deleteEntry(b.dataset.deleteEntry)));
    container
      .querySelector('[data-action="waste-csv"]')
      ?.addEventListener('click', () =>
        downloadCsv(dateFiltered('waste-from', 'waste-to'), 'pakowanie-odpad.csv'),
      );
    container.querySelector('#report-period')?.addEventListener('change', (e) => {
      const range = preset(e.target.value);
      if (range) {
        container.querySelector('#report-from').value = range[0];
        container.querySelector('#report-to').value = range[1];
      }
    });
    for (const fmt of ['pdf', 'xlsx', 'ods', 'report-csv', 'xml'])
      container
        .querySelector(`[data-action="${fmt}"]`)
        ?.addEventListener('click', () => exportReport(fmt));
    container
      .querySelector('[data-action="export-json"]')
      ?.addEventListener('click', () =>
        download(
          JSON.stringify(
            { format: 'emburn-mes-2-demo-pakowanie', version: 1, data: state },
            null,
            2,
          ),
          'pakowanie-demo.json',
          'application/json',
        ),
      );
    container.querySelector('[data-import]')?.addEventListener('change', async (e) => {
      try {
        const file = e.target.files?.[0];
        if (!file || !can('pakowanie.data.import_export')) return;
        if (file.size > 5 * 1024 * 1024) throw Error('Plik przekracza 5 MB.');
        const imported = importData(JSON.parse(await file.text()));
        const existing = new Set([
          ...(state.importIds || []),
          ...state.entries.map((x) => x.id),
          ...state.corrections.map((x) => x.id),
        ]);
        const entries = [],
          corrections = [];
        let skipped = 0,
          oldCorrections = 0;
        for (const [kind, rows] of [
          ['entry', imported.entries],
          ['correction', imported.corrections],
        ]) {
          for (const row of rows) {
            const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              row.id,
            );
            const id = uuid
              ? row.id
              : await legacyPackingId(kind === 'entry' ? row.id : 'correction:' + row.id);
            if (existing.has(id)) {
              skipped++;
              if (kind === 'correction' && state.entries.some((x) => x.id === id)) oldCorrections++;
              continue;
            }
            if (!bobina.orders.some((o) => String(o.id) === String(row.orderId)))
              throw Error('Nieznane zlecenie: ' + (row.orderName || row.orderId));
            if (
              kind === 'entry' &&
              (![row.packed, row.shortage, row.cartonWaste].every(
                (n) => Number.isSafeInteger(Number(n)) && Number(n) >= 0,
              ) ||
                !['1', '2', '3'].includes(String(row.shift)))
            )
              throw Error('Nieprawidłowe ilości lub zmiana.');
            existing.add(id);
            (kind === 'entry' ? entries : corrections).push({
              ...row,
              id,
              ...(kind === 'entry' ? { legacyImport: true } : {}),
            });
          }
        }
        if (
          (entries.length && !can('pakowanie.entry.add')) ||
          (corrections.length && !can('pakowanie.corrections.add'))
        )
          throw Error('Brak uprawnień do dodania wpisów lub korekt.');
        const note = oldCorrections
          ? ' ' +
            oldCorrections +
            ' korekt jest już zapisanych jako wpisy. Wymagają osobnego sprawdzenia.'
          : '';
        if (!entries.length && !corrections.length) {
          status('Wszystkie pozycje są już w bazie. Pominięto ' + skipped + '.' + note);
          return;
        }
        if (entries.length + corrections.length > 200)
          throw Error('Jednorazowy import obejmuje maksymalnie 200 pozycji.');
        if (
          !confirm(
            'Dodać ' +
              entries.length +
              ' wpisów i ' +
              corrections.length +
              ' korekt? Pominięto ' +
              skipped +
              ' istniejących pozycji. Ustawienia pozostaną bez zmian.' +
              note,
          )
        )
          return;
        commit(
          {
            ...state,
            entries: [...state.entries, ...entries],
            corrections: [...state.corrections, ...corrections],
          },
          'Zaimportowano dane',
        );
      } catch (err) {
        status(err.message || 'Nie udało się wczytać JSON.');
      } finally {
        e.target.value = '';
      }
    });
  }
  function preset(key) {
    if (key === 'custom') return null;
    const now = new Date(),
      date = (d) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      start = new Date(now),
      end = new Date(now);
    if (key === 'all') {
      const dates = state.entries
        .map((e) => e.date)
        .filter(Boolean)
        .sort();
      return [dates[0] || date(now), date(now)];
    }
    if (key === 'm0') {
      start.setDate(1);
      end.setMonth(end.getMonth() + 1, 0);
    } else if (key === 'm1') {
      start.setMonth(start.getMonth() - 1, 1);
      end.setDate(0);
    } else if (key === 'q0') {
      const q = Math.floor(now.getMonth() / 3) * 3;
      start.setMonth(q, 1);
      end.setMonth(q + 3, 0);
    } else if (key === 'q1') {
      const q = Math.floor(now.getMonth() / 3) * 3 - 3;
      start.setMonth(q, 1);
      end.setMonth(q + 3, 0);
    } else {
      const monday = (now.getDay() + 6) % 7;
      start.setDate(now.getDate() - monday - (key === 'w1' ? 7 : 0));
      end.setTime(start.getTime());
      end.setDate(start.getDate() + 6);
    }
    return [date(start), date(end)];
  }
  function isoWeek(value) {
    const d = new Date(`${value}T12:00:00`);
    if (Number.isNaN(d.getTime())) return 'Nieznany tydzień';
    d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
    const first = new Date(d.getFullYear(), 0, 4);
    first.setDate(first.getDate() + 3 - ((first.getDay() + 6) % 7));
    const week = 1 + Math.round((d - first) / 604800000);
    return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
  }
  function reportEntries() {
    const from = container.querySelector('#report-from')?.value || '0000-01-01',
      to = container.querySelector('#report-to')?.value || '9999-12-31',
      orderId = container.querySelector('#report-order')?.value || '';
    return state.entries
      .filter((e) => e.date >= from && e.date <= to && (!orderId || e.orderId === orderId))
      .map((e) => ({
        ...e,
        orderName: model().find((o) => o.id === e.orderId)?.name || e.orderName || 'Nieznane',
      }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.orderName.localeCompare(b.orderName));
  }
  function reportGroups(es, key) {
    const groups = new Map();
    for (const e of es) {
      const k = key(e);
      let g = groups.get(k);
      if (!g)
        groups.set(
          k,
          (g = {
            entries: 0,
            packed: 0,
            shortage: 0,
            cartonWaste: 0,
            shifts: new Set(),
            people: new Set(),
          }),
        );
      g.entries++;
      g.packed += Number(e.packed) || 0;
      g.shortage += Number(e.shortage) || 0;
      g.cartonWaste += Number(e.cartonWaste) || 0;
      g.shifts.add(`${e.date}|${e.shift}`);
      (e.employees || []).forEach((p) => g.people.add(p));
    }
    return [...groups].sort(([a], [b]) =>
      String(a).localeCompare(String(b), 'pl', { numeric: true }),
    );
  }
  async function exportReport(fmt) {
    if (!can('pakowanie.reports.export')) return status('Brak uprawnienia do eksportu.');
    const from = container.querySelector('#report-from')?.value || '',
      to = container.querySelector('#report-to')?.value || '',
      layout = container.querySelector('#report-layout')?.value || 'split',
      es = reportEntries(),
      selected = container.querySelector('#report-order')?.value || '',
      orders = model().filter((o) => !selected || o.id === selected),
      base = `raport_pakowanie_${from}_${to}`;
    if (!from || !to) return status('Wybierz daty początku i końca raportu.');
    if (from > to) return status('Data „Od” nie może być późniejsza niż „Do”.');
    if (!es.length) return status('Brak wpisów Pakowania w wybranym okresie.');
    const picked = new Set(es.map((e) => e.orderId)),
      os = orders.filter((o) => picked.has(o.id)),
      total = (k) => es.reduce((a, e) => a + (Number(e[k]) || 0), 0),
      workers = new Map();
    for (const e of es) {
      const ps = e.employees?.length ? e.employees : ['—'];
      for (const p of ps) {
        const g = workers.get(p) || {
          entries: 0,
          packed: 0,
          shortage: 0,
          cartonWaste: 0,
          shifts: new Set(),
        };
        g.entries++;
        g.packed += (Number(e.packed) || 0) / ps.length;
        g.shortage += (Number(e.shortage) || 0) / ps.length;
        g.cartonWaste += (Number(e.cartonWaste) || 0) / ps.length;
        g.shifts.add(`${e.date}|${e.shift}`);
        workers.set(p, g);
      }
    }
    const orderRows = os.map((o) => [
        o.name,
        o.target,
        o.produced,
        o.packed,
        o.shortage,
        o.wip1,
        o.wip2,
        o.target ? Math.min(100, (o.produced / o.target) * 100) : 0,
        o.target ? Math.min(100, (o.packed / o.target) * 100) : 0,
      ]),
      workerRows = [...workers]
        .sort(([a], [b]) => a.localeCompare(b, 'pl'))
        .map(([name, g]) => [
          name,
          g.shifts.size,
          g.entries,
          Math.round(g.packed),
          Math.round(g.shortage),
          Math.round(g.cartonWaste),
        ]),
      periodRows = (key) =>
        reportGroups(es, key).map(([name, g]) => [
          name,
          g.shifts.size,
          g.entries,
          g.packed,
          g.shortage,
          g.cartonWaste,
        ]),
      entryRows = es.map((e) => [
        e.date,
        e.orderName,
        (e.employees || []).join(', '),
        e.shift,
        e.packed,
        e.shortage,
        e.cartonWaste,
        e.reason,
        e.hours,
        e.down,
        e.notes,
      ]),
      summaryRows = [
        ['Wskaźnik', 'Wartość'],
        ['Okres', `${from} — ${to}`],
        ['Wpisy', es.length],
        ['Spakowano [szt.]', total('packed')],
        ['Braki rolek [szt.]', total('shortage')],
        ['Odpad kartoników [szt.]', total('cartonWaste')],
        ['Zlecenia z wpisami', os.length],
        ['Pakowacze', workers.size],
        ['Zmiany', new Set(es.map((e) => `${e.date}|${e.shift}`)).size],
      ],
      orderHead = [
        'Zlecenie',
        'Cel',
        'Produkcja Bobiny',
        'Spakowano',
        'Braki rolek',
        'WIP 1',
        'WIP 2',
        'Postęp produkcji [%]',
        'Postęp pakowania [%]',
      ],
      workerHead = [
        'Pakowacz',
        'Zmiany',
        'Wpisy',
        'Przypisana produkcja',
        'Przypisane braki',
        'Przypisany odpad',
      ],
      periodHead = ['Okres', 'Zmiany', 'Wpisy', 'Spakowano', 'Braki rolek', 'Odpad kartoników'],
      entryHead = [
        'Data',
        'Zlecenie',
        'Pakowacze',
        'Zmiana',
        'Spakowano',
        'Braki rolek',
        'Odpad kartoników',
        'Przyczyna',
        'Czas pracy [h]',
        'Przestój [min]',
        'Uwagi',
      ];
    try {
      if (fmt === 'report-csv') {
        const blocks = [
          ['PODSUMOWANIE'],
          ...summaryRows,
          [],
          ['POSTĘP ZLECEŃ'],
          orderHead,
          ...orderRows,
          [],
          ['PAKOWACZE'],
          workerHead,
          ...workerRows,
          [],
          ['TYGODNIE'],
          periodHead,
          ...periodRows((e) => isoWeek(e.date)),
          [],
          ['MIESIĄCE'],
          periodHead,
          ...periodRows((e) => e.date.slice(0, 7)),
          [],
          ['KWARTAŁY'],
          periodHead,
          ...periodRows(
            (e) => `${e.date.slice(0, 4)}-Q${Math.floor((Number(e.date.slice(5, 7)) - 1) / 3) + 1}`,
          ),
          [],
          ['WPISY'],
          entryHead,
          ...entryRows,
        ];
        download(
          '\ufeff' +
            blocks
              .map((r) =>
                Array.isArray(r)
                  ? r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(';')
                  : '',
              )
              .join('\r\n'),
          base + '.csv',
          'text/csv;charset=utf-8',
        );
        return;
      }
      if (fmt === 'xml') {
        const x = (v) =>
            String(v ?? '')
              .replaceAll('&', '&amp;')
              .replaceAll('<', '&lt;')
              .replaceAll('>', '&gt;')
              .replaceAll('"', '&quot;')
              .replaceAll("'", '&apos;'),
          elem = (n, v) => `<${n}>${x(v)}</${n}>`,
          periodXml = (name, key) =>
            `<${name}>${reportGroups(es, key)
              .map(
                ([k, g]) =>
                  `<Okres nazwa="${x(k)}" zmiany="${g.shifts.size}" wpisy="${g.entries}" spakowano="${g.packed}" braki="${g.shortage}" odpadKartonikow="${g.cartonWaste}"/>`,
              )
              .join('')}</${name}>`;
        const xml = `<?xml version="1.0" encoding="UTF-8"?><RaportPakowania od="${x(from)}" do="${x(to)}"><Podsumowanie>${summaryRows
          .slice(2)
          .map(([k, v]) => elem('Wskaznik', `${k}: ${v}`))
          .join(
            '',
          )}</Podsumowanie><Zlecenia>${os.map((o) => `<Zlecenie nazwa="${x(o.name)}" cel="${o.target}" produkcjaBobiny="${o.produced}" spakowano="${o.packed}" braki="${o.shortage}" wip1="${o.wip1}" wip2="${o.wip2}"/>`).join('')}</Zlecenia><Pakowacze>${[...workers].map(([name, g]) => `<Pakowacz nazwa="${x(name)}" zmiany="${g.shifts.size}" wpisy="${g.entries}" spakowano="${g.packed}" braki="${g.shortage}" odpadKartonikow="${g.cartonWaste}"/>`).join('')}</Pakowacze>${periodXml('Tygodnie', (e) => isoWeek(e.date))}${periodXml('Miesiace', (e) => e.date.slice(0, 7))}${periodXml('Kwartaly', (e) => `${e.date.slice(0, 4)}-Q${Math.floor((Number(e.date.slice(5, 7)) - 1) / 3) + 1}`)}<Wpisy>${es.map((e) => `<Wpis>${elem('Data', e.date)}${elem('Zlecenie', e.orderName)}${elem('Pakowacze', (e.employees || []).join(', '))}${elem('Zmiana', e.shift)}${elem('Spakowano', e.packed)}${elem('BrakiRolek', e.shortage)}${elem('OdpadKartonikow', e.cartonWaste)}${elem('Przyczyna', e.reason)}${elem('CzasPracy', e.hours)}${elem('PrzestojMin', e.down)}${elem('Uwagi', e.notes)}</Wpis>`).join('')}</Wpisy></RaportPakowania>`;
        download(xml, base + '.xml', 'application/xml;charset=utf-8');
        return;
      }
      if (fmt === 'xlsx' || fmt === 'ods') {
        await loadVendorAsset('xlsx');
        const X = window.XLSX;
        if (!X) throw Error('Biblioteka arkuszy nie jest załadowana.');
        const book = X.utils.book_new(),
          add = (name, head, body) =>
            X.utils.book_append_sheet(
              book,
              X.utils.aoa_to_sheet([head, ...body]),
              name.slice(0, 31),
            );
        add('Podsumowanie', ['Wskaźnik', 'Wartość'], summaryRows.slice(1));
        add('Postęp zleceń', orderHead, orderRows);
        add('Pakowacze', workerHead, workerRows);
        add(
          'Wg tygodni',
          periodHead,
          periodRows((e) => isoWeek(e.date)),
        );
        add(
          'Wg miesięcy',
          periodHead,
          periodRows((e) => e.date.slice(0, 7)),
        );
        add(
          'Wg kwartałów',
          periodHead,
          periodRows(
            (e) => `${e.date.slice(0, 4)}-Q${Math.floor((Number(e.date.slice(5, 7)) - 1) / 3) + 1}`,
          ),
        );
        if (layout === 'split')
          for (const o of os)
            add(
              o.name,
              entryHead,
              entryRows.filter((_, i) => es[i].orderId === o.id),
            );
        add('Wpisy', entryHead, entryRows);
        X.writeFile(book, base + (fmt === 'ods' ? '.ods' : '.xlsx'), { bookType: fmt });
        return;
      }
      if (fmt === 'pdf') {
        const corrections = (state.corrections || [])
          .filter((c) => c.date >= from && c.date <= to && (!selected || c.orderId === selected))
          .map((c) => [
            c.date,
            model().find((o) => o.id === c.orderId)?.name || 'Nieznane',
            c.field === 'packed' ? 'Spakowano' : 'Braki rolek',
            c.delta > 0 ? '+' + nfmt(c.delta) : nfmt(c.delta),
            c.reason,
            c.note,
          ]);
        await exportPdfReport({
          es,
          os,
          from,
          to,
          layout,
          total,
          workers,
          orderRows,
          workerRows,
          periodRows,
          entryRows,
          corrections,
          state,
          base,
        });
        return;
      }
    } catch (error) {
      status(error.message || 'Nie udało się przygotować raportu.');
    }
  }
  async function exportPdfReport(data) {
    await loadVendorAsset('jspdf');
    const Pdf = window.jspdf?.jsPDF;
    if (!Pdf) throw Error('Nie załadowała się lokalna biblioteka PDF.');
    const response = await fetch('./vendor/bobina-font.ttf');
    if (!response.ok) throw Error('Nie udało się załadować polskiej czcionki raportu.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const doc = new Pdf({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.addFileToVFS('pakowanie.ttf', btoa(binary));
    doc.addFont('pakowanie.ttf', 'Pakowanie', 'normal');
    const W = 297,
      H = 210,
      M = 12,
      CW = W - M * 2,
      navy = [21, 56, 97],
      ink = [27, 45, 66],
      muted = [100, 120, 143],
      pale = [237, 243, 250],
      line = [206, 219, 233];
    let y = 0;
    const set = (size = 7, color = ink) => {
      doc.setFont('Pakowanie', 'normal');
      doc.setFontSize(size);
      doc.setTextColor(...color);
    };
    const date = (s) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
      return m ? `${m[3]}.${m[2]}.${m[1]}` : String(s || '—');
    };
    const fmt = (n) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: 1 });
    const pageHead = (first) => {
      doc.setFillColor(...navy);
      doc.rect(0, 0, W, first ? 27 : 16, 'F');
      set(7, [220, 232, 245]);
      doc.text(String(data.state.config.company || 'EMBURN · MES 2.0'), M, 7);
      set(first ? 17 : 9, [255, 255, 255]);
      doc.text(first ? 'Raport pakowania' : 'Raport pakowania · ciąg dalszy', M, first ? 17 : 11);
      if (first) {
        set(7, [220, 232, 245]);
        doc.text(
          `${date(data.from)} — ${date(data.to)} · ${data.layout === 'split' ? 'szczegółowy' : 'zbiorczy'}`,
          M,
          23,
        );
        y = 33;
      } else y = 22;
    };
    const addPage = () => {
      doc.addPage();
      pageHead(false);
    };
    pageHead(true);
    const ensure = (h) => {
      if (y + h > H - 14) addPage();
    };
    const section = (title) => {
      ensure(10);
      set(11, navy);
      doc.text(title, M, y + 4);
      doc.setDrawColor(...line);
      doc.line(M, y + 6, W - M, y + 6);
      y += 10;
    };
    const cards = (items) => {
      const gap = 3,
        w = (CW - gap * (items.length - 1)) / items.length,
        h = 17;
      ensure(h + 3);
      items.forEach((it, i) => {
        const x = M + i * (w + gap);
        doc.setFillColor(...pale);
        doc.roundedRect(x, y, w, h, 1.2, 1.2, 'F');
        set(6, muted);
        doc.text(String(it[0]), x + 2, y + 5);
        set(10, navy);
        doc.text(String(it[1]), x + 2, y + 12.5);
      });
      y += h + 4;
    };
    const table = (title, heads, rows, widths) => {
      section(title);
      const drawHead = () => {
        ensure(9);
        doc.setFillColor(...navy);
        doc.rect(M, y, CW, 8, 'F');
        set(6, [255, 255, 255]);
        let x = M;
        heads.forEach((h, i) => {
          doc.text(String(h), x + 1, y + 5, { maxWidth: widths[i] - 2 });
          x += widths[i];
        });
        y += 8;
      };
      if (!rows.length) {
        set(7, muted);
        doc.text('Brak danych w wybranym okresie.', M, y + 2);
        y += 7;
        return;
      }
      drawHead();
      rows.forEach((row, index) => {
        const cells = row.map((v, i) =>
            doc.splitTextToSize(String(v ?? '—'), Math.max(4, widths[i] - 2.5)),
          ),
          rh = Math.min(19, Math.max(6, Math.max(...cells.map((c) => c.length)) * 3 + 2));
        if (y + rh > H - 14) {
          addPage();
          drawHead();
        }
        if (index % 2 === 0) {
          doc.setFillColor(247, 249, 252);
          doc.rect(M, y, CW, rh, 'F');
        }
        doc.setDrawColor(...line);
        doc.line(M, y + rh, W - M, y + rh);
        let x = M;
        set(6.2);
        cells.forEach((cell, i) => {
          doc.text(cell.slice(0, 5), x + 1, y + 3.5, { maxWidth: widths[i] - 2.5 });
          x += widths[i];
        });
        y += rh;
      });
      y += 3;
    };
    const shifts = new Set(data.es.map((e) => `${e.date}|${e.shift}`)),
      days = new Set(data.es.map((e) => e.date)),
      people = new Set(data.es.flatMap((e) => e.employees || [])),
      packed = Number(data.total('packed')) || 0,
      shortage = Number(data.total('shortage')) || 0,
      waste = Number(data.total('cartonWaste')) || 0,
      avgShift = shifts.size ? packed / shifts.size : 0,
      shortagePct = packed + shortage ? (shortage / (packed + shortage)) * 100 : 0;
    const orderPdf = data.orderRows.map((r) => [
      r[0],
      fmt(r[1]),
      fmt(r[2]),
      fmt(r[3]),
      fmt(r[4]),
      fmt(r[5]),
      fmt(r[6]),
      fmt(r[7]) + '%',
      fmt(r[8]) + '%',
    ]);
    const workers = [...data.workers]
      .sort(([a], [b]) => a.localeCompare(b, 'pl'))
      .map(([name, g]) => [
        name,
        g.shifts.size,
        g.entries,
        fmt(g.packed),
        fmt(g.shortage),
        fmt(g.cartonWaste),
      ]);
    const periodRows = (key) => data.periodRows(key);
    const timeRows = (key, label) =>
      periodRows(key).map((r) => [
        label(r[0]),
        r[1],
        r[2],
        fmt(r[3]),
        fmt(r[4]),
        r[3] + r[4] ? `${((r[4] / (r[3] + r[4])) * 100).toFixed(1)}%` : '0,0%',
      ]);
    cards([
      ['Spakowano w okresie', fmt(packed) + ' szt.'],
      ['Braki rolek', fmt(shortage) + ' szt.'],
      ['Braki rolek [%]', shortagePct.toFixed(1) + '%'],
      ['Odpad kartoników', fmt(waste) + ' szt.'],
      ['Średnio / zmianę', fmt(avgShift) + ' szt.'],
    ]);
    cards([
      ['Dni pracy', days.size],
      ['Zmiany', shifts.size],
      ['Wpisy pakowania', data.es.length],
      ['Pakowacze', people.size],
      ['Zlecenia', data.os.length],
    ]);
    table(
      'Postęp zleceń',
      [
        'Zlecenie',
        'Cel',
        'Produkcja Bobiny',
        'Spakowano',
        'Braki rolek',
        'WIP 1',
        'WIP 2',
        'Postęp prod.',
        'Postęp pak.',
      ],
      orderPdf,
      [43, 22, 29, 25, 24, 24, 24, 31, 31],
    );
    table(
      'Obecność pakowaczy',
      ['Pracownik', 'Zmiany', 'Wpisy', 'Spakowano*', 'Braki*', 'Odpad kartoników*'],
      workers,
      [55, 28, 28, 45, 45, 44],
    );
    set(6, muted);
    doc.text(
      '* Ilości produkcji i odpadów są rozdzielone równo między pakowaczy wpisanych na danej zmianie.',
      M,
      y,
    );
    y += 5;
    table(
      'Rozbicie tygodniowe',
      ['Tydzień ISO', 'Zmiany', 'Wpisy', 'Spakowano [szt.]', 'Braki [szt.]', 'Braki [%]'],
      timeRows(
        (e) => isoWeek(e.date),
        (x) => x,
      ),
      [50, 32, 30, 54, 50, 45],
    );
    table(
      'Rozbicie miesięczne',
      ['Miesiąc', 'Zmiany', 'Wpisy', 'Spakowano [szt.]', 'Braki [szt.]', 'Braki [%]'],
      timeRows(
        (e) => e.date.slice(0, 7),
        (x) => x,
      ),
      [50, 32, 30, 54, 50, 45],
    );
    table(
      'Rozbicie kwartalne',
      ['Kwartał', 'Zmiany', 'Wpisy', 'Spakowano [szt.]', 'Braki [szt.]', 'Braki [%]'],
      timeRows(
        (e) => `${e.date.slice(0, 4)}-Q${Math.floor((Number(e.date.slice(5, 7)) - 1) / 3) + 1}`,
        (x) => x,
      ),
      [50, 32, 30, 54, 50, 45],
    );
    const daily = new Map();
    for (const e of data.es) {
      const g = daily.get(e.date) || {
        shifts: new Set(),
        entries: 0,
        packed: 0,
        shortage: 0,
        waste: 0,
      };
      g.shifts.add(String(e.shift));
      g.entries++;
      g.packed += Number(e.packed) || 0;
      g.shortage += Number(e.shortage) || 0;
      g.waste += Number(e.cartonWaste) || 0;
      daily.set(e.date, g);
    }
    table(
      'Podsumowanie dzienne',
      ['Data', 'Zmiany', 'Wpisy', 'Spakowano', 'Braki rolek', 'Odpad kartoników'],
      [...daily]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([d, g]) => [
          date(d),
          g.shifts.size,
          g.entries,
          fmt(g.packed),
          fmt(g.shortage),
          fmt(g.waste),
        ]),
      [42, 35, 35, 53, 53, 53],
    );
    if (data.corrections.length)
      table(
        'Korekty w okresie',
        ['Data', 'Zlecenie', 'Pole', 'Zmiana', 'Powód', 'Uwagi'],
        data.corrections.map((r) => [date(r[0]), ...r.slice(1)]),
        [24, 42, 30, 22, 55, 80],
      );
    if (data.state.config.pdfHistory !== false) {
      const heads = [
          'Data',
          'Zlecenie',
          'Pakowacze',
          'Zm.',
          'Spakowano',
          'Braki',
          'Odpad kart.',
          'Przyczyna',
          'Czas h',
          'Przestój min',
          'Uwagi',
        ],
        widths = [18, 29, 32, 10, 22, 17, 20, 36, 13, 19, 57],
        rows = data.entryRows.map((r) => [
          date(r[0]),
          r[1],
          r[2],
          r[3],
          fmt(r[4]),
          fmt(r[5]),
          fmt(r[6]),
          r[7] || '—',
          r[8],
          r[9],
          r[10] || '—',
        ]);
      if (data.layout === 'split' && data.os.length > 1) {
        for (const order of data.os)
          table(
            `Historia wpisów · ${order.name}`,
            heads,
            rows.filter((_, i) => data.entryRows[i][1] === order.name),
            widths,
          );
      } else
        table(
          data.os.length === 1 ? `Historia wpisów · ${data.os[0].name}` : 'Historia wpisów',
          heads,
          rows,
          widths,
        );
    }
    for (let p = 1; p <= doc.getNumberOfPages(); p++) {
      doc.setPage(p);
      doc.setDrawColor(...line);
      doc.line(M, H - 10, W - M, H - 10);
      set(6, muted);
      doc.text(String(data.state.config.footer || 'Raport wewnętrzny · Pakowanie'), M, H - 5);
      doc.text(`${p} / ${doc.getNumberOfPages()}`, W - M, H - 5, { align: 'right' });
    }
    const blob = doc.output('blob'),
      url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download = `${data.base}.pdf`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    status(`Pobrano plik PDF: ${data.base}.pdf.`);
  }
  function reportTable(es) {
    return `<div class="packing-table-wrap"><table><thead><tr><th>Data</th><th>Zlecenie</th><th>Pakowacze</th><th>Zmiana</th><th>Spakowano</th><th>Braki rolek</th><th>Odpad kartoników</th><th>Przyczyna / uwagi</th></tr></thead><tbody>${es.map((e) => `<tr><td>${esc(e.date)}</td><td>${esc(e.orderName)}</td><td>${esc((e.employees || []).join(', '))}</td><td>${esc(e.shift)}</td><td>${nfmt(e.packed)}</td><td>${nfmt(e.shortage)}</td><td>${nfmt(e.cartonWaste)}</td><td>${esc([e.reason, e.notes].filter(Boolean).join(' · '))}</td></tr>`).join('') || '<tr><td colspan="8">Brak wpisów.</td></tr>'}</tbody></table></div>`;
  }
  function downloadCsv(es, name) {
    const rows = [
      [
        'Data',
        'Zlecenie',
        'Pakowacze',
        'Zmiana',
        'Spakowano',
        'Braki rolek',
        'Odpad kartoników',
        'Przyczyna',
        'Uwagi',
      ],
      ...es.map((e) => [
        e.date,
        model().find((o) => o.id === e.orderId)?.name || '',
        (e.employees || []).join('; '),
        e.shift,
        e.packed,
        e.shortage,
        e.cartonWaste,
        e.reason,
        e.notes,
      ]),
    ];
    download(
      '\ufeff' +
        rows
          .map((r) => r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(';'))
          .join('\r\n'),
      name,
      'text/csv;charset=utf-8',
    );
  }
  function download(data, name, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  draw();
  installProductionRefresh(
    container,
    'pakowanie',
    async (safe) => {
      await load();
      if (!safe()) return false;
      draw();
    },
    () => saving,
  );
}
