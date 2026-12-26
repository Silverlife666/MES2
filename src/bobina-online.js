import { historyStatuses } from './bobina-history-status.js?v=mes2-43';
import { paperSelect, setPaperValue } from './bobina-paper-select.js?v=mes2-43';
import { installProductionRefresh } from './auto-refresh.js?v=mes2-43';
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=mes2-43';
import { mountOnlineReports } from './bobina-online-reports.js?v=mes2-43';
import { mountOnlineStock, partitionTestStock } from './bobina-online-stock.js?v=mes2-43';
import { shiftBounds } from './bobina-shifts.js?v=mes2-43';
import { mountOnlineShifts } from './bobina-online-shifts.js?v=mes2-43';
import { sharedSession } from './shared-session.js?v=mes2-43';
import { displayEmployeeName } from './member-label.js?v=mes2-43';
import { mountBobinaSettingsJson } from './bobina-settings-json.js?v=mes2-43';
import { confirmAdminAction } from './admin-online.js?v=mes2-43';
import { createProductionAuth } from './auth-production.js?v=mes2-43';
import { productionProject } from './production-project.js?v=mes2-43';
import { onlineState, onlineStock, detectOpenBobbins } from './bobina-online-calcs.js?v=mes2-43';
import { mountBobinaEntryEditor } from './bobina-entry-editor.js?v=mes2-43';
import { renderBobinaSummary } from './bobina-summary.js?v=mes2-43';
import { totalForOrder } from './bobina-reports.js?v=mes2-43';
import { exportReport } from './bobina-export.js?v=mes2-43';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
function editBobinaOrder(
  order,
  { papers = [], capacities = [], lengths = [], made = null, saveChange } = {},
) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'bobina-edit-dialog';
    const options = (values, current) =>
      [
        ...new Set(
          [...(Array.isArray(values) ? values : []), current]
            .map(Number)
            .filter((x) => Number.isFinite(x) && x > 0),
        ),
      ]
        .sort((a, b) => a - b)
        .map(
          (n) => `<option value="${n}" ${Number(current) === n ? 'selected' : ''}>${n} m</option>`,
        )
        .join('');
    const paperList = [
      ...new Set(
        [...(Array.isArray(papers) ? papers : []), order.paper]
          .map((x) => String(x || '').trim())
          .filter(Boolean),
      ),
    ];
    d.innerHTML = `<form class="bobina-edit-form">
   <h2>Edytuj zlecenie</h2>
   <p class="bobina-edit-progress">${made === null ? 'Cel: ' + esc(order.target) + ' szt.' : 'Wykonano: <strong>' + esc(made) + '</strong> z ' + esc(order.target) + ' szt.'} · ${order.closed ? 'zamknięte' : 'otwarte'}</p>
   <div class="bobina-edit-grid">
    <label class="wide">Nazwa / numer zlecenia<input name="name" required maxlength="100" value="${esc(order.name)}"></label>
    <label>Ilość docelowa [szt.]<input name="target" type="number" min="1" step="1" required value="${esc(order.target)}"></label>
    <label>Termin<input name="due" type="date" value="${esc(order.due || '')}"></label>
    <label class="wide check"><input name="undecided" type="checkbox" ${order.due ? '' : 'checked'}> Termin do ustalenia</label>
    <label class="wide">Rodzaj zlecenia<select name="kind"><option value="client" ${order.kind !== 'stock' ? 'selected' : ''}>Pod klienta</option><option value="stock" ${order.kind === 'stock' ? 'selected' : ''}>Stock</option></select></label>
    <label class="wide">Typ papieru<select name="paper"><option value="">Nie ustawiono</option>${paperList.map((x) => `<option value="${esc(x)}" ${x === order.paper ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
    <label>Pojemność bobiny<select name="capacity"><option value="0" ${!Number(order.capacity) ? 'selected' : ''}>Nie ustawiono</option>${options(capacities, order.capacity)}<option value="custom">Inna wartość…</option></select><input name="capacityCustom" type="number" min="0" step="any" hidden></label>
    <label>Długość rolki<select name="length"><option value="0" ${!Number(order.roll_length) ? 'selected' : ''}>Nie ustawiono</option>${options(lengths, order.roll_length)}<option value="custom">Inna wartość…</option></select><input name="lengthCustom" type="number" min="0" step="any" hidden></label>
    <label class="wide">Powód zmiany<input name="reason" required maxlength="500" placeholder="Wpisz powód zmiany"></label>
   </div>
   <p class="bobina-edit-error" role="status" hidden></p><div class="bobina-edit-actions"><button type="button" data-cancel>Anuluj</button><button type="submit">Zapisz</button></div>
  </form>`;
    document.body.append(d);
    const f = d.querySelector('form'),
      el = (n) => f.elements.namedItem(n);
    const dueSync = () => {
      el('due').disabled = el('undecided').checked;
      if (el('undecided').checked) el('due').value = '';
    };
    el('undecided').onchange = dueSync;
    dueSync();
    for (const name of ['capacity', 'length']) {
      const sync = () => {
        const custom = el(name).value === 'custom';
        el(name + 'Custom').hidden = !custom;
        el(name + 'Custom').required = custom;
      };
      el(name).onchange = sync;
      sync();
    }
    let saved = false,
      saving = false;
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (saving) return;
      const data = Object.fromEntries(new FormData(f));
      for (const n of ['capacity', 'length'])
        data[n] = Number(data[n] === 'custom' ? data[n + 'Custom'] : data[n]);
      data.due = el('undecided').checked ? '' : data.due;
      const error = f.querySelector('.bobina-edit-error'),
        buttons = [...f.querySelectorAll('button')];
      error.hidden = true;
      saving = true;
      buttons.forEach((b) => (b.disabled = true));
      try {
        await saveChange(data);
        saved = true;
        d.close();
      } catch (err) {
        error.textContent = err.message || 'Nie udało się zapisać zmian.';
        error.hidden = false;
      } finally {
        saving = false;
        buttons.forEach((b) => (b.disabled = false));
      }
    };
    f.querySelector('[data-cancel]').onclick = () => d.close();
    d.addEventListener('cancel', (e) => {
      if (saving) e.preventDefault();
    });
    d.addEventListener(
      'close',
      () => {
        d.remove();
        resolve(saved);
      },
      { once: true },
    );
    d.showModal();
    el('name').focus();
  });
}
function editBobinaFields(title, fields) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog'),
      f = document.createElement('form');
    d.className = 'panel';
    d.style.cssText =
      'width:min(480px,92vw);border:1px solid #c5d5e5;border-radius:12px;padding:22px';
    f.className = 'demo-form';
    const h = document.createElement('h2');
    h.textContent = title;
    f.append(h);
    for (const x of fields) {
      const l = document.createElement('label'),
        i = document.createElement(x.options ? 'select' : 'input');
      l.textContent = x.label;
      i.name = x.name;
      if (x.options) {
        for (const [value, label] of x.options) {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = label;
          i.append(option);
        }
        i.value = x.value ?? '';
      } else {
        i.type = x.type || 'text';
        if (i.type === 'checkbox') i.checked = !!x.value;
        else i.value = x.value ?? '';
      }
      i.required = !!x.required;
      if (i.type === 'number') {
        i.min = '0';
        i.step = '1';
      }
      l.append(i);
      f.append(l);
      if (x.name === 'due' && x.type === 'date') {
        const toggle = document.createElement('label'),
          check = document.createElement('input');
        check.type = 'checkbox';
        check.name = 'dueUndecided';
        check.checked = !!x.undecided;
        const sync = () => {
          i.disabled = check.checked;
          if (check.checked) i.value = '';
        };
        check.onchange = sync;
        toggle.append(check, document.createTextNode(' Termin do ustalenia'));
        f.append(toggle);
        sync();
      }
    }
    const save = document.createElement('button'),
      cancel = document.createElement('button');
    save.className = cancel.className = 'button';
    save.textContent = title.startsWith('Usuń') ? 'Usuń' : 'Zapisz';
    cancel.textContent = 'Anuluj';
    cancel.type = 'button';
    f.append(save, cancel);
    d.append(f);
    document.body.append(d);
    let result = null;
    f.onsubmit = (e) => {
      e.preventDefault();
      result = Object.fromEntries(new FormData(f));
      for (const x of fields)
        if (x.type === 'checkbox') result[x.name] = f.elements.namedItem(x.name).checked;
      d.close();
    };
    cancel.onclick = () => d.close();
    d.addEventListener(
      'close',
      () => {
        d.remove();
        resolve(result);
      },
      { once: true },
    );
    d.showModal();
  });
}
// Zaznaczenie obejmuje widoczne pozycje, również po zastosowaniu filtrów.
function mountBatchSelection(panel, rows, identify, actions, execute) {
  if (!panel || !rows.length || !actions.length) return;
  const toolbar = document.createElement('div');
  toolbar.className = 'bobina-batch-toolbar';
  toolbar.innerHTML =
    '<label><input type="checkbox" data-all> Zaznacz widoczne</label><strong data-count>0 zaznaczonych</strong>';
  const selected = new Set(),
    all = toolbar.querySelector('[data-all]'),
    count = toolbar.querySelector('[data-count]'),
    buttons = [];
  for (const action of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = action.label;
    button.disabled = true;
    button.onclick = () => execute(action, [...selected]);
    toolbar.append(button);
    buttons.push(button);
  }
  const items = rows.map((row) => {
    const id = identify(row),
      cell = row.tagName === 'TR' ? document.createElement('td') : document.createElement('label'),
      check = document.createElement('input');
    check.type = 'checkbox';
    check.setAttribute('aria-label', 'Zaznacz pozycję');
    cell.className = 'bobina-batch-check';
    cell.append(check);
    row.prepend(cell);
    return { row, id, check };
  });
  const refresh = () => {
    count.textContent = selected.size + ' zaznaczonych';
    buttons.forEach((b) => (b.disabled = !selected.size));
    const visible = items.filter((x) => !x.row.hidden);
    all.checked = !!visible.length && visible.every((x) => x.check.checked);
    all.indeterminate = visible.some((x) => x.check.checked) && !all.checked;
  };
  for (const item of items)
    item.check.onchange = () => {
      item.check.checked ? selected.add(item.id) : selected.delete(item.id);
      refresh();
    };
  all.onchange = () => {
    for (const item of items.filter((x) => !x.row.hidden)) {
      item.check.checked = all.checked;
      all.checked ? selected.add(item.id) : selected.delete(item.id);
    }
    refresh();
  };
  const list = rows[0].tagName === 'TR' ? rows[0].closest('table') : rows[0].parentElement;
  const lists =
    rows[0].tagName === 'TR' ? [...new Set(rows.map((row) => row.closest('table')))] : [list];
  if (rows[0].tagName === 'TR')
    for (const table of lists) {
      const head = table.querySelector('thead tr');
      if (head) {
        const th = document.createElement('th');
        th.textContent = 'Wybór';
        head.prepend(th);
      }
    }
  const orderGroups = panel.querySelector('#order-list');
  if (orderGroups) orderGroups.before(toolbar);
  else list.before(toolbar);
  const observer = new MutationObserver(refresh);
  for (const item of lists)
    observer.observe(item, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  refresh();
}
function remnantAge(day) {
  const d = Date.parse(String(day || '').slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(d)) return 0;
  const now = new Date(),
    today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.floor((today - d) / 86400000));
}
function remnantDate(day) {
  const s = String(day || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('.') : '—';
}
export function mountOnlineBobina(container) {
  const client = sharedSession.client;
  let member = null,
    permissions = new Set(),
    activeTab = 'orders',
    pendingArchive = null;
  const can = (key) => member?.role === 'admin' || permissions.has(key);
  function login() {
    location.hash = '#/';
  }
  async function draw(message = '', canRender = () => true) {
    let orders,
      entries,
      shifts,
      stock = [],
      corrections = [],
      members = [],
      audit = [],
      auditError = '',
      remotePrefs = {};
    let employeeNames = new Map();
    const readAll = async (resource) => {
      let rows = [],
        page = [];
      do {
        page = await client.request(resource, { limit: 1000, offset: rows.length });
        rows.push(...page);
      } while (page.length === 1000);
      return rows;
    };
    try {
      [orders, entries, shifts] = await Promise.all(
        ['mes2_orders', 'mes2_entries', 'mes2_shifts'].map(readAll),
      );
      remotePrefs = await client.request('rpc/mes2_bobina_settings', { method: 'POST', body: {} });
      employeeNames = new Map(Object.entries(remotePrefs.employeeNames || {}));
      if (can('bobina.stock')) stock = await readAll('mes2_stock');
      if (can('bobina.correct')) corrections = await readAll('mes2_corrections');
      if (can('system.permissions.manage'))
        audit = await client
          .request('rpc/mes2_admin_audit_log', { method: 'POST', body: {} })
          .catch((e) => {
            auditError = e.message;
            return [];
          });
    } catch (e) {
      container.innerHTML = `<section class="panel"><p class="warning">${esc(e.message)}</p><button id="online-back">Wróć do logowania</button></section>`;
      container.querySelector('#online-back').onclick = () => login();
      return;
    }
    if (!canRender()) return false;
    const canAllEntries = can('bobina.entry.read_all'),
      canAnyEntries = canAllEntries || can('bobina.entry.read_own'),
      canManageOrders = can('bobina.order.manage'),
      canManageEntries = can('bobina.entry.edit'),
      canDeleteEntries = can('bobina.entry.delete'),
      canSeeSummary = can('bobina.summary.view'),
      canSeeReports = canSeeSummary,
      canExport = can('bobina.export'),
      canSeePlan = can('bobina.plan.view'),
      canManagePlan = can('bobina.plan.manage'),
      canSeeShifts =
        can('bobina.shift.read_all') || can('bobina.shift.read_own') || can('bobina.shift.add'),
      canSeeStock = can('bobina.stock'),
      canSeeCorrections = can('bobina.correct'),
      canCalculate = can('bobina.calc'),
      canSeeRemnants = can('bobina.remnants'),
      canUseData = can('bobina.data'),
      canConfigure = can('bobina.config'),
      canSeeLog = can('bobina.log');
    const entriesChronological = [...entries].sort(
        (a, b) =>
          String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
          String(a.id).localeCompare(String(b.id)),
      ),
      ordersLatest = [...orders]
        .filter((o) => !o.deleted_at)
        .sort(
          (a, b) =>
            String(b.created_at || '').localeCompare(String(a.created_at || '')) ||
            String(b.id).localeCompare(String(a.id)),
        ),
      state = onlineState(
        orders,
        entriesChronological,
        shifts,
        can('bobina.correct') ? corrections : [],
      ),
      stockParts = partitionTestStock(stock, orders, entries),
      warehouse = can('bobina.stock')
        ? onlineStock(
            { ...state, stockWastePct: remotePrefs.config?.stockWastePct ?? 1 },
            stockParts.active,
          )
        : { incomplete: [], rows: [] },
      options = ordersLatest
        .filter((o) => !o.closed)
        .map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`)
        .join(''),
      openBobbins = detectOpenBobbins(state.entries).filter((b) =>
        orders.some((o) => o.id === b.orderId && !o.closed && !o.deleted_at),
      );
    const activeOrderIds = new Set(orders.filter((o) => !o.deleted_at).map((o) => o.id)),
      activeCorrections = corrections.filter((c) => activeOrderIds.has(c.order_id)),
      archivedCorrections = corrections.filter((c) => !activeOrderIds.has(c.order_id));
    const prefsKey = `mes2-bobina-prefs-${member.id}`,
      localPrefs = (() => {
        try {
          return JSON.parse(localStorage.getItem(prefsKey) || '{}');
        } catch {
          return {};
        }
      })(),
      prefs = {
        ...(remotePrefs?.config || {}),
        plan: remotePrefs?.plan || {},
        calc: localPrefs.calc || {},
      },
      openOrderIds = new Set(orders.filter((o) => !o.closed && !o.deleted_at).map((o) => o.id));
    prefs.plan = Object.fromEntries(
      Object.entries(prefs.plan).map(([m, ids]) => [
        m,
        Array.isArray(ids) ? [...new Set(ids.filter((id) => openOrderIds.has(id)))] : [],
      ]),
    );
    const allMachines = [
        ...new Set(
          [
            ...(prefs.machines || []),
            ...entries.filter((e) => openOrderIds.has(e.order_id)).map((x) => x.machine),
            ...Object.entries(prefs.plan)
              .filter(([, ids]) => ids.length)
              .map(([m]) => m),
          ]
            .filter(Boolean)
            .map(String),
        ),
      ].sort((a, b) => a.localeCompare(b, 'pl')),
      sumProduced = entries.reduce((n, x) => n + (Number(x.produced) || 0), 0),
      sumWaste = entries.reduce((n, x) => n + (Number(x.waste) || 0), 0),
      sumDowntime = entries.reduce((n, x) => n + (Number(x.downtime_minutes) || 0), 0),
      wasteGroups = new Map(),
      downGroups = new Map();
    for (const x of entries) {
      const reason = x.waste_reason || 'Bez podanej przyczyny';
      const row = wasteGroups.get(reason) || { pieces: 0 };
      row.pieces += Number(x.waste) || 0;
      wasteGroups.set(reason, row);
      const downReason = x.down_reason || 'Bez podanej przyczyny';
      const down = downGroups.get(downReason) || { minutes: 0 };
      down.minutes += Number(x.downtime_minutes) || 0;
      downGroups.set(downReason, down);
    }
    const employeeName = (id) =>
      displayEmployeeName(
        employeeNames.get(id) ||
          (id === member.id ? member.email || 'Moje konto' : 'Konto niedostępne'),
      );
    const paperField = (options = {}) =>
      paperSelect(prefs.papers || [], { value: prefs.defaultPaper || '', ...options });
    const tabDefs = [
      ...(can('module.bobina.access') ? [['orders', 'Zlecenia']] : []),
      ...(can('bobina.plan.view') ? [['plan', 'Plan produkcji']] : []),
      ...(can('bobina.entry.add') || can('bobina.entry.read_own') || can('bobina.entry.read_all')
        ? [['entry', 'Wpisy produkcyjne']]
        : []),
      ...(can('bobina.remnants') ? [['remnants', 'Resztki bobin']] : []),
      ...(can('bobina.shift.add') || can('bobina.shift.read_own') || can('bobina.shift.read_all')
        ? [['shifts', 'Zmiany']]
        : []),
      ...(can('bobina.stock') ? [['stock', 'Magazyn']] : []),
      ...(can('bobina.calc') ? [['cost', 'Kalkulator']] : []),
      ...(can('bobina.summary.view')
        ? [
            ['summary', 'Podsumowanie'],
            ['waste', 'Odpad i przestoje'],
            ['reports', 'Raporty'],
          ]
        : []),
      ...(can('bobina.correct') ? [['corrections', 'Korekty']] : []),
      ...(can('bobina.data') ? [['data', 'Import / eksport']] : []),
      ...(can('bobina.config') ? [['config', 'Konfiguracja']] : []),
      ...(can('bobina.log') ? [['log', 'Log']] : []),
    ];
    const historyStatus = historyStatuses(entriesChronological);
    const entryDisplayStatus = (entry) =>
      entry.record_status === 'inventory'
        ? { key: 'inventory', label: 'Inwentaryzacja' }
        : entry.record_status === 'order_remnant'
          ? { key: 'order_remnant', label: 'Resztka po zamknięciu zlecenia' }
          : {
              key: historyStatus.get(entry.id),
              label:
                historyStatus.get(entry.id) === 'complete'
                  ? 'Zakończona'
                  : historyStatus.get(entry.id) === 'resumed'
                    ? 'Wznowiona'
                    : 'W toku',
            };
    const entryFilterLabel = (name, v) =>
      name === 'employee'
        ? employeeName(v)
        : name === 'order'
          ? orders.find((o) => o.id === v)?.name || 'Zlecenie archiwalne'
          : v;
    const entryFilterOptions = (name, label, values) =>
        `<label>${label}<select id="online-entry-${name}" autocomplete="off"><option value="">Wszystkie</option>${[
          ...new Set(values.filter(Boolean).map(String)),
        ]
          .sort((a, b) =>
            String(entryFilterLabel(name, a)).localeCompare(
              String(entryFilterLabel(name, b)),
              'pl',
            ),
          )
          .map((v) => `<option value="${esc(v)}">${esc(entryFilterLabel(name, v))}</option>`)
          .join('')}</select></label>`,
      entryFilters = `<div class="online-entry-filters"><label>Od daty<input type="date" id="online-entry-from" autocomplete="off"></label><label>Do daty<input type="date" id="online-entry-to" autocomplete="off"></label>${entryFilterOptions(
        'order',
        'Zlecenie',
        ordersLatest.map((x) => x.id),
      )}${entryFilterOptions(
        'employee',
        'Pracownik',
        entriesChronological.map((x) => x.employee_id),
      )}${entryFilterOptions(
        'machine',
        'Maszyna',
        entriesChronological.map((x) => x.machine),
      )}${entryFilterOptions(
        'shift',
        'Zmiana',
        entriesChronological.map((x) => x.shift),
      )}${entryFilterOptions(
        'paper',
        'Typ papieru',
        entriesChronological.map((x) => x.paper),
      )}<label>Status<select id="online-entry-status"><option value="">Wszystkie</option><option value="complete">Zakończona</option><option value="resumed">Wznowiona</option><option value="open">W toku</option><option value="inventory">Inwentaryzacja</option><option value="order_remnant">Resztka po zamknięciu zlecenia</option></select></label><label>Sortuj<select id="online-entry-sort"><option value="added">Ostatnio dodane</option><option value="date-desc">Data produkcji ↓</option><option value="date-asc">Data produkcji ↑</option><option value="order">Zlecenie A–Z</option><option value="employee">Pracownik A–Z</option></select></label></div>`;
    const tabOrder = [
      'orders',
      'plan',
      'entry',
      'summary',
      'remnants',
      'shifts',
      'stock',
      'cost',
      'waste',
      'corrections',
      'reports',
      'config',
      'data',
      'log',
    ];
    tabDefs.sort(([a], [b]) => tabOrder.indexOf(a) - tabOrder.indexOf(b));
    if (!tabDefs.some(([id]) => id === activeTab)) activeTab = tabDefs[0][0];
    const priorEntryView = Object.fromEntries(
      [
        'entry-search',
        'online-entry-from',
        'online-entry-to',
        'online-entry-order',
        'online-entry-employee',
        'online-entry-machine',
        'online-entry-shift',
        'online-entry-paper',
        'online-entry-status',
        'online-entry-sort',
      ]
        .map((id) => [id, container.querySelector('#' + id)?.value])
        .filter(([, v]) => v !== undefined),
    );
    const orderGroups = () =>
      [
        ['client', 'Zlecenia pod klienta'],
        ['stock', 'Zlecenia Stock'],
      ]
        .map(([kind, label]) => {
          const group = ordersLatest.filter((o) => (o.kind || 'client') === kind);
          const rows = group
            .map((o) => {
              const made = totalForOrder(state, o.id),
                left = Math.max(0, Number(o.target) - made);
              const days = new Set(
                entries
                  .filter((e) => e.order_id === o.id && Number(e.produced) > 0)
                  .map((e) => e.day),
              ).size;
              let forecast = left === 0 ? 'Zrealizowane' : 'Brak danych do prognozy';
              if (left > 0 && days && made > 0 && !o.closed) {
                const perDay = made / days,
                  workdays = Math.ceil(left / perDay),
                  date = new Date();
                let remaining = workdays;
                if (workdays < 20000) {
                  while (remaining > 0) {
                    date.setDate(date.getDate() + 1);
                    if (date.getDay() !== 0 && date.getDay() !== 6) remaining--;
                  }
                  forecast =
                    'ok. ' +
                    date.toLocaleDateString('pl-PL') +
                    ' · `' +
                    Math.round(perDay).toLocaleString('pl-PL') +
                    ' szt./dzień · ' +
                    workdays +
                    ' dni rob.' +
                    (days < 3 ? ' · mało danych (' + days + ' dni)' : '');
                }
              }
              const actions = canManageOrders
                ? `<span class="online-row-actions bobina-order-actions"><button type="button" data-update-order="${esc(o.id)}">Edytuj</button><button type="button" data-toggle-order="${esc(o.id)}">${o.closed ? 'Otwórz' : 'Zamknij'}</button><button type="button" data-delete-order="${esc(o.id)}">Usuń</button></span>`
                : '';
              return `<tr data-order-row><td><strong>${esc(o.name)}</strong></td><td>${esc(o.target)}</td><td>${o.due ? esc(o.due) : 'Do ustalenia'}</td><td>${canSeeSummary ? made : '—'}</td><td>${o.closed ? 'Zamknięte' : 'Otwarte'}</td><td>${canSeeSummary ? esc(forecast) : '—'}</td><td>—</td><td>${actions}</td></tr>`;
            })
            .join('');
          return `<section class="bobina-order-group"><h3>${label} (${group.length})</h3>${rows ? `<div class="table-wrap"><table><thead><tr><th>Zlecenie</th><th>Docelowo</th><th>Termin</th><th>Wykonano</th><th>Status</th><th>Prognoza zakończenia</th><th>Koniec wg planu</th><th>Akcja</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="panel-note">Brak zleceń w tej grupie.</p>'}</section>`;
        })
        .join('');
    container.innerHTML = `${moduleHeading('Bobina', 1, 'Rejestruj produkcję bobin, zlecenia i pozostałości.')}
 <div class="online-summary"><div><span>Otwarte zlecenia</span><strong>${orders.filter((o) => !o.closed && !o.deleted_at).length}</strong></div><div><span>Aktywne resztki</span><strong>${openBobbins.length}</strong></div><div><span>Wpisy produkcyjne</span><strong>${entries.length}</strong></div></div>
 <nav class="online-tabs" aria-label="Sekcje Bobiny">${tabDefs.map(([id, label]) => `<button type="button" class="online-tab" data-tab="${id}" aria-selected="${activeTab === id}">${label}</button>`).join('')}</nav>
 <div class="online-panels">
 <section class="panel online-panel" data-online-panel="orders"><div class="online-section-head"><div><span class="online-kicker">PLANOWANIE</span><h2>Zlecenia</h2></div><p>Dodawaj zadania, zapisuj terminy i kontroluj postęp.</p></div><div class="online-list-tools"><label>Szukaj zlecenia<input type="search" id="order-search" placeholder="Nazwa lub numer"></label><span>${orders.length} zleceń</span></div><div id="order-list">${orderGroups()}</div>${canManageOrders ? `<section class="panel online-new-record"><h3>+ Dodaj zlecenie</h3><form id="online-order" class="demo-form"><label>Rodzaj zlecenia<select name="kind"><option value="client">Klient</option><option value="stock">Stock</option></select></label><label>Nazwa<input name="name" required maxlength="100"></label><label>Cel<input name="target" type="number" min="1" step="1" required></label><label>Termin<input name="due" type="date" id="new-order-due"></label><label><input type="checkbox" name="dueUndecided" id="new-order-undecided"> Termin do ustalenia</label><label>Papier${paperField()}</label><label>Pojemność bobiny [m]<input type="number" name="capacity" min="0" step="any" value="0"></label><label>Długość rolki [m]<input type="number" name="length" min="0" step="any" value="0"></label><button>Dodaj zlecenie</button></form></section>` : ''}${canManageOrders ? `<details class="panel bobina-material"><summary>Materiał zlecenia i status</summary><form id="online-material" class="demo-form"><label>Zlecenie<select name="id" required><option value="">Wybierz…</option>${ordersLatest.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label><label>Typ papieru${paperField()}</label><label>Pojemność bobiny [m]<input name="capacity" type="number" min="0" step="any" required></label><label>Długość rolki [m]<input name="length" type="number" min="0" step="any" required></label><label>Status<select name="closed"><option value="false">Otwarte</option><option value="true">Zamknięte</option></select></label><label>Powód zmiany<input name="reason" required maxlength="500"></label><button class="button">Zapisz materiał</button></form></details>` : ''}</section>
 <section class="panel online-panel" data-online-panel="entry"><div class="online-section-head"><div><span class="online-kicker">PRODUKCJA</span><h2>Wpisy produkcyjne</h2></div><p>Rejestruj produkcję, odpady i postęp bobin.</p></div><p>${member.role === 'operator' ? 'Operator widzi tylko swoje wpisy.' : 'Widok obejmuje wszystkich pracowników.'}</p><div class="online-list-tools"><label>Szukaj wpisu<input type="search" id="entry-search" autocomplete="off" placeholder="Data, maszyna, bobina…"></label><span id="entry-visible-count">${entries.length} wpisów</span></div>${entryFilters}<button type="button" id="entry-clear-filters">Wyczyść filtry</button><div class="bobina-history-wrap"><table class="bobina-history"><thead><tr><th>Data</th><th>Zlecenie</th><th>Bobina</th><th>Typ papieru</th><th>Pracownik</th><th>Maszyna</th><th>Zmiana</th><th>Wykonano</th><th>Odpad</th><th>Status</th><th>Wpisano przez</th><th>Akcje</th></tr></thead><tbody id="entry-list">${entriesChronological.map((x) => `<tr data-entry-paper="${esc(x.paper)}" data-entry-status="${entryDisplayStatus(x).key}" data-entry-search="${esc(x.notes || '')}" data-entry-created="${esc(x.created_at)}" data-entry-id="${esc(x.id)}" data-entry-order-name="${esc(orders.find((o) => o.id === x.order_id)?.name || 'Zlecenie archiwalne')}" data-entry-employee-name="${esc(employeeName(x.employee_id))}" data-entry-date="${esc(x.day)}" data-entry-order="${esc(x.order_id)}" data-entry-employee="${esc(x.employee_id)}" data-entry-machine="${esc(x.machine)}" data-entry-shift="${esc(x.shift)}"><td>${esc(x.day)}</td><td><strong>${esc(orders.find((o) => o.id === x.order_id)?.name || 'Zlecenie archiwalne')}</strong></td><td>${esc(String(x.bobbin || '').split('|').length === 4 ? String(x.bobbin).split('|')[3] : x.bobbin)}</td><td>${esc(x.paper)}</td><td>${esc(employeeName(x.employee_id))}</td><td>${esc(x.machine)}</td><td>${esc(x.shift)}</td><td>${esc(x.produced)}</td><td>${esc(x.waste || 0)}</td><td><span class="history-status ${entryDisplayStatus(x).key}">${entryDisplayStatus(x).label}</span></td><td>${esc(displayEmployeeName(x.created_by_name || (x.created_by ? employeeName(x.created_by) : '—')))}</td><td><div class="history-actions">${canManageEntries ? `<button type="button" data-edit-entry="${esc(x.id)}">Edytuj</button>` : ''}${canDeleteEntries ? `<button type="button" class="history-delete" data-delete-entry="${esc(x.id)}">Usuń</button>` : ''}</div></td></tr>`).join('') || '<tr><td colspan="12">Brak wpisów.</td></tr>'}</tbody></table></div><section class="panel bobina-full-editor" id="bobina-entry-editor" hidden></section>${can('bobina.entry.add') ? `<section class="panel online-new-record bobina-entry-card"><h3>Dodaj wpis produkcyjny</h3><form id="online-entry" class="online-entry-form"><div class="online-form-grid"><label>Zlecenie<select name="order" required><option value="">Wybierz zlecenie…</option>${options}</select></label><label>Data<input name="day" type="date" required></label><label>Pracownik<input value="${esc(displayEmployeeName(member.email || 'Zalogowane konto'))}" readonly></label><label>Maszyna<select name="machine" required>${[...new Set([prefs.defaultMachine, ...(prefs.machines || [])].filter(Boolean))].map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('')}</select></label><label>Zmiana<select name="shift"><option>1</option><option>2</option><option>3</option></select></label><label>Czas pracy maszyny na zmianie [h]<input type="number" name="machineHours" min="0.25" max="24" step="0.01" required></label><p class="panel-note bobina-hours-note">Domyślnie pełna zmiana. Zmieniony czas dotyczy tej daty, maszyny i zmiany w zakładce Zmiany.</p><label>Wykonano [szt.]<input type="number" name="produced" min="0" step="1" required></label><label>Odpad [szt.]<input type="number" name="waste" min="0" step="1" value="0"></label></div><section class="online-extra bobina-entry-material"><h4>Bobina, materiał i uwagi</h4><div class="online-form-grid"><label>Wznów otwartą bobinę<select name="bobbin"><option value="">Nowa bobina — indeks dzienny</option>${openBobbins.map((b) => `<option value="${esc(b.bobbin)}" data-order="${esc(b.orderId)}" data-paper="${esc(b.paper)}" data-capacity="${b.capacity}" data-length="${b.length}" data-remaining="${b.remaining}">Wznów: ${esc(orders.find((o) => o.id === b.orderId)?.name || 'zlecenie')} · ${esc(b.bobbin.split('|').length === 4 ? 'indeks ' + b.bobbin.split('|')[3] : b.bobbin)} · ${esc(b.date)} (${b.remaining} m)</option>`).join('')}</select></label><label>Numer bobiny<input name="bobbinNumber" placeholder="Wybierz zlecenie, dzień i maszynę" readonly></label><label>Typ papieru${paperField()}</label><label>Pojemność bobiny [m]<input type="number" name="capacity" min="0" step="any" value="0" required></label><label>Długość rolki [m]<input type="number" name="length" min="0" step="any" value="6" required></label><label>Reszta bobiny [m]<input type="number" name="remaining" min="0" step="any" value="0" readonly></label><label>Odpad [m]<input name="wasteMeters" type="number" min="0" step="any" value="0" readonly></label><label>Przyczyna odpadu<select name="reason"><option value="">— brak —</option>${(prefs.reasons || []).map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}</select></label><label>Bobina zakończona?<select name="done"><option value="false">NIE</option><option value="true">TAK</option></select></label><label>Przestój [min]<input type="number" name="downMinutes" min="0" max="480" step="1" value="0"></label><label>Przyczyna przestoju<select name="downReason"><option value="">— brak —</option>${(prefs.downReasons || []).map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}</select></label><label>Uwagi<textarea name="notes" maxlength="1000"></textarea></label></div></section><button class="button">Dodaj wpis</button></form></section>` : '<p class="panel-note">Brak uprawnienia do dodawania wpisów.</p>'}</section>
 <section class="panel online-panel bobina-remnants" data-online-panel="remnants"><div class="online-section-head"><div><span class="online-kicker">W TOKU</span><h2>Stan resztek bobin</h2></div></div>
 <div class="bobina-remnant-stats"><div><span>Otwarte bobiny</span><strong>${openBobbins.length}</strong></div><div><span>Suma resztek [m]</span><strong>${openBobbins.reduce((n, b) => n + Number(b.remaining || 0), 0).toLocaleString('pl-PL')}</strong></div><div><span>Starsze niż 7 dni</span><strong>${openBobbins.filter((b) => remnantAge(b.date) > 7).length}</strong></div></div>
 <div class="table-wrap"><table><thead><tr><th>Zlecenie</th><th>Maszyna</th><th>Typ papieru</th><th>Bobina</th><th>Ostatni wpis</th><th>Dni</th><th>Resztka [m]</th><th>≈ szt.</th>${canManageEntries ? '<th>Akcja</th>' : ''}</tr></thead><tbody>${openBobbins.map((b) => `<tr data-remnant-id="${esc(b.id)}"><td>${esc(orders.find((o) => o.id === b.orderId)?.name || '')}</td><td>${esc(b.machine || '—')}</td><td>${esc(b.paper || '—')}</td><td>${esc(b.bobbin.split('|').length === 4 ? b.bobbin.split('|')[3] : b.bobbin)}${Number(b.capacity) > 0 ? ' (' + esc(b.capacity) + ' m)' : ''}</td><td>${esc(remnantDate(b.date))}</td><td class="${remnantAge(b.date) > 7 ? 'remnant-old' : ''}">${remnantAge(b.date)}</td><td>${esc(b.remaining)}</td><td>${Number(b.length) > 0 ? Math.floor(Number(b.remaining) / Number(b.length)) : '—'}</td>${canManageEntries ? `<td><button type="button" class="remnant-close" data-close-remnant="${esc(b.id)}">Spisz</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="${canManageEntries ? 9 : 8}">Brak otwartych bobin.</td></tr>`}</tbody></table></div>
 <p class="panel-note">Resztka to rozpoczęta, niezakończona bobina. „Spisz” zamyka bobinę i księguje pozostałość jako odpad.</p></section>
 <div class="online-panel" data-online-panel="shifts" id="online-shifts-root"></div>
 <div class="online-panel" data-online-panel="stock" id="online-stock-root"></div>
 ${
   canSeeCorrections
     ? `<section class="panel online-panel" data-online-panel="corrections">
 <div class="online-section-head"><div><span class="online-kicker">ROZLICZENIE</span><h2>Korekta stanu wykonanych rolek</h2></div></div>
 <p class="panel-note">Korekta zmienia wynik zlecenia. Pierwotne wpisy produkcyjne pozostają bez zmian.</p>
 <form id="online-correction" class="demo-form">
 <label>Zlecenie<select name="order" required><option value="">Wybierz…</option>${ordersLatest.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label>
 <label>Stan według systemu<input name="system" readonly></label>
 <label>Stan faktyczny [szt.]<input type="number" name="counted" min="0" step="1" required></label>
 <label>Powód<select name="reason"><option>Inwentaryzacja</option><option>Błąd zliczenia</option><option>Pomyłka we wpisie</option><option>Inne</option></select></label>
 <label>Uwaga<input name="note" maxlength="200"></label><button class="button">Zapisz korektę</button></form>
 <h3>Historia korekt</h3><div class="table-wrap"><table><thead><tr><th>Data</th><th>Zlecenie</th><th>System → stan</th><th>Różnica</th><th>Powód</th><th>Uwaga</th><th>Operacja</th></tr></thead><tbody>
 ${
   [...activeCorrections]
     .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
     .map(
       (c) =>
         `<tr><td>${esc(String(c.created_at).slice(0, 10))}</td><td>${esc(orders.find((o) => o.id === c.order_id)?.name || 'Zlecenie')}${orders.find((o) => o.id === c.order_id)?.deleted_at ? ' · usunięte' : ''}</td><td>${c.system_count == null ? '—' : esc(c.system_count) + ' → ' + esc(c.actual_count)}</td><td>${Number(c.delta) > 0 ? '+' : ''}${esc(c.delta)}</td><td>${esc(c.reason)}</td><td>${esc(c.note || '')}</td><td><button type="button" data-undo-correction="${esc(c.id)}">${c.transfer_id ? 'Cofnij transfer' : 'Cofnij korektę'}</button></td></tr>`,
     )
     .join('') || '<tr><td colspan="7">Brak korekt dla bieżących zleceń.</td></tr>'
 }</tbody></table></div>
 ${
   archivedCorrections.length
     ? `<details class="online-extra"><summary>Archiwum usuniętych zleceń · ${archivedCorrections.length} korekt</summary>
 <p class="panel-note">Historia tylko do odczytu. Te korekty nie wpływają na bieżące zlecenia.</p>
 <div class="table-wrap"><table><thead><tr><th>Data</th><th>Zlecenie</th><th>Różnica</th><th>Powód</th></tr></thead><tbody>
 ${archivedCorrections.map((c) => `<tr><td>${esc(String(c.created_at).slice(0, 10))}</td><td>${esc(orders.find((o) => o.id === c.order_id)?.name || 'Zlecenie archiwalne')}</td><td>${Number(c.delta) > 0 ? '+' : ''}${esc(c.delta)}</td><td>${esc(c.reason)}</td></tr>`).join('')}</tbody></table></div></details>`
     : ''
 }</section>
 <section class="panel online-panel" data-online-panel="corrections"><h2>Transfer rolek między zleceniami</h2>
 <p class="panel-note">Transfer tworzy dwie powiązane korekty. Stan WIP pakowania nie jest sprawdzany.</p>
 <form id="online-transfer" class="demo-form"><label>Ze zlecenia<select name="from" required><option value="">Wybierz…</option>${ordersLatest.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label>
 <label>Na zlecenie<select name="to" required><option value="">Wybierz…</option>${ordersLatest.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label>
 <label>Ilość [szt.]<input name="quantity" type="number" min="1" step="1" required></label><label>Uwaga<input name="note" maxlength="150"></label><button class="button">Przenieś rolki</button></form></section>`
     : ''
 }
 <div class="online-panel" data-online-panel="reports" id="online-reports-root"></div>
${canSeeSummary ? `${renderBobinaSummary(state, ordersLatest, prefs)}` : ''}${canSeeSummary ? `<section class="panel online-panel" data-online-panel="waste"><div class="online-section-head"><div><span class="online-kicker">JAKOŚĆ</span><h2>Odpad i przestoje</h2></div><p>Sumy pogrupowane według przyczyny z wpisów produkcyjnych.</p></div><h3>Odpad według przyczyny</h3><div class="table-wrap"><table><thead><tr><th>Przyczyna</th><th>Odpad [szt.]</th></tr></thead><tbody>${[...wasteGroups].map(([reason, v]) => `<tr><td>${esc(reason)}</td><td>${v.pieces}</td></tr>`).join('') || '<tr><td colspan="2">Brak odpadów.</td></tr>'}</tbody></table></div><h3>Przestoje według przyczyny</h3><div class="table-wrap"><table><thead><tr><th>Przyczyna</th><th>Przestój [min]</th></tr></thead><tbody>${[...downGroups].map(([reason, v]) => `<tr><td>${esc(reason)}</td><td>${v.minutes}</td></tr>`).join('') || '<tr><td colspan="2">Brak przestojów.</td></tr>'}</tbody></table></div><p class="panel-note">Łączny przestój: ${sumDowntime} min.</p></section>` : ''}${canCalculate ? `<section class="panel online-panel" data-online-panel="cost"><div class="online-section-head"><div><span class="online-kicker">NARZĘDZIA</span><h2>Kalkulator kosztu rolki</h2></div><p>Wartości zapisują się lokalnie w tej przeglądarce.</p></div><form id="online-cost" class="demo-form"><label>Cena papieru [zł/kg]<input name="price" type="number" min="0" step="any" value="${Number(prefs.calc?.price ?? 5)}"></label><label>Szerokość rolki [cm]<input name="width" type="number" min="0" step="any" value="${Number(prefs.calc?.width ?? 10)}"></label><label>Gramatura [g/m²]<input name="gsm" type="number" min="0" step="any" value="${Number(prefs.calc?.gsm ?? 34)}"></label><label>Długość rolki [m]<input name="length" type="number" min="0" step="any" value="${Number(prefs.calc?.length ?? 20)}"></label><label>Odpad [%]<input name="wastePct" type="number" min="0" max="99.9" step="any" value="${Number(prefs.calc?.wastePct ?? 3)}"></label><label>Stawka pracownika [zł/h]<input name="wage" type="number" min="0" step="any" value="${Number(prefs.calc?.wage ?? 35)}"></label><label>Pracownicy<input name="people" type="number" min="0" step="any" value="${Number(prefs.calc?.people ?? 2)}"></label><label>Godziny na zmianę<input name="hours" type="number" min="0" step="any" value="${Number(prefs.calc?.hours ?? 8)}"></label><label>Rolek na zmianę<input name="rolls" type="number" min="1" step="any" value="${Number(prefs.calc?.rolls ?? 4000)}"></label><label>Tuleja [zł/szt.]<input name="core" type="number" min="0" step="any" value="${Number(prefs.calc?.core ?? 0.05)}"></label><label>Opakowanie [zł/szt.]<input name="pack" type="number" min="0" step="any" value="${Number(prefs.calc?.pack ?? 0.1)}"></label><label>Energia i inne [zł/h]<input name="energy" type="number" min="0" step="any" value="${Number(prefs.calc?.energy ?? 40)}"></label><label>Koszty ogólne [%]<input name="overhead" type="number" min="0" max="99.9" step="any" value="${Number(prefs.calc?.overhead ?? 10)}"></label><label>Marża [% ceny sprzedaży]<input name="margin" type="number" min="0" max="99.9" step="any" value="${Number(prefs.calc?.margin ?? 20)}"></label><button>Oblicz koszt i cenę</button><button type="button" id="online-cost-actual">Podstaw odpad i tempo z wpisów</button></form><div id="online-cost-result" role="status" aria-live="polite"></div></section>` : ''}${
      canSeePlan
        ? `<section class="panel online-panel" data-online-panel="plan"><div class="online-section-head"><div><span class="online-kicker">HARMONOGRAM</span><h2>Plan produkcji</h2></div><p>Wspólna kolejka zleceń zapisana w bazie firmowej.</p></div>${
            allMachines
              .map((machine) => {
                const ids =
                    prefs.plan?.[machine] ||
                    ordersLatest.filter((o) => !o.closed && o.machine === machine).map((o) => o.id),
                  queue = ids
                    .map((id) => orders.find((o) => o.id === id))
                    .filter((o) => o && !o.closed && !o.deleted_at);
                return `<article class="online-plan-card"><div class="online-plan-head"><strong>${esc(machine)}</strong><select aria-label="Dodaj zlecenie do kolejki" data-plan-add="${esc(machine)}" ${canManagePlan ? '' : 'disabled'}><option value="">Dodaj zlecenie…</option>${ordersLatest
                  .filter((o) => !o.closed && !ids.includes(o.id))
                  .map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`)
                  .join(
                    '',
                  )}</select></div><ol>${queue.map((o, i) => `<li><span>${esc(o.name)} · pozostało ${Math.max(0, Number(o.target) - totalForOrder(state, o.id))} szt.</span><span class="online-plan-actions"><button type="button" data-plan-move="${esc(machine)}" data-i="${i}" data-d="-1" ${canManagePlan ? '' : 'disabled'} ${i ? '' : 'disabled'}>↑</button><button type="button" data-plan-move="${esc(machine)}" data-i="${i}" data-d="1" ${canManagePlan ? '' : 'disabled'} ${i === queue.length - 1 ? 'disabled' : ''}>↓</button><button type="button" data-plan-remove="${esc(machine)}" data-i="${i}" ${canManagePlan ? '' : 'disabled'}>Usuń</button></span></li>`).join('') || '<li>Brak zleceń w kolejce.</li>'}</ol></article>`;
              })
              .join('') ||
            '<p>Brak maszyn w aktywnym planie. Dodaj maszyny w konfiguracji Bobiny.</p>'
          }</section>`
        : ''
    }${canUseData ? `<section class="panel online-panel" data-online-panel="data"><div class="online-section-head"><div><span class="online-kicker">KOPIA DANYCH</span><h2>Import i eksport</h2></div><p>Kopie Bobiny 1.0 można wczytać do odizolowanej bazy firmowej po przypisaniu pracowników do aktywnych kont.</p></div><button id="online-export-json" class="button">Eksportuj JSON</button>${canManageOrders && can('bobina.entry.add') ? `<form id="online-archive-import" class="demo-form"><label>Archiwum Bobiny 1.0 (JSON)<input id="online-import-file" type="file" accept="application/json,.json" required></label><div id="online-import-preview" class="panel-note" aria-live="polite">Wybierz archiwum, aby zobaczyć liczbę zleceń, wpisów i pracowników wymagających mapowania.</div><button type="submit" class="button">Zimportuj archiwum do bazy firmowej</button></form><p class="panel-note">Import jest bezpieczny do ponownego uruchomienia: rozpoznane wpisy i korekty nie zostaną zdublowane. Dane są przypisywane do kont wskazanych poniżej.</p>` : ''}</section>` : ''}
 ${
   canConfigure
     ? `<section class="panel online-panel" data-online-panel="config"><div class="online-section-head"><div><span class="online-kicker">USTAWIENIA</span><h2>Konfiguracja robocza</h2></div><p>Domyślne wartości, normy i godziny zmian.</p></div><p class="panel-note">Zmiany zapisują się w bazie firmowej. Dostęp do edycji kontroluje uprawnienie „Konfiguracja Bobiny”.</p><form id="online-config" class="demo-form local-config-form"><div class="config-group"><h3>Dane produkcyjne</h3><div class="local-config-grid"><label>Pracownicy (po przecinku)<input name="employees" value="${esc((prefs?.employees || []).join(', '))}"></label><label>Maszyny (po przecinku)<input name="machines" value="${esc((prefs?.machines || []).join(', '))}"></label><label>Typy papieru (po przecinku)<input name="papers" value="${esc((prefs?.papers || []).join(', '))}"></label><label>Pojemności bobin [m]<input name="capacities" value="${esc((prefs?.capacities || []).join(', '))}"></label><label>Długości rolek [m]<input name="lengths" value="${esc((prefs?.lengths || []).join(', '))}"></label><label>Normy wydajności — maszyna=szt./h<input name="norms" value="${esc(
         Object.entries(prefs?.norms || {})
           .map(([m, n]) => m + '=' + n)
           .join(', '),
       )}" placeholder="Nowa=235, Stara=275"></label></div></div><div class="config-group"><h3>Domyślne wartości i jakość</h3><div class="local-config-grid"><label>Planowany odpad [%]<input name="waste" type="number" min="0" max="100" step="0.1" value="${Number(prefs?.waste) || 0}"></label><label>Próg ostrzegawczy odpadu [%] (0 = wyłączony)<input name="wasteAlert" type="number" min="0" max="100" step="0.1" value="${Number(prefs?.wasteAlert) || 0}"></label><label>Przyczyny odpadu (po przecinku)<input name="reasons" value="${esc((prefs?.reasons || []).join(', '))}"></label><label>Domyślna zmiana<select name="shift"><option ${prefs?.shift === '1' ? 'selected' : ''}>1</option><option ${prefs?.shift === '2' ? 'selected' : ''}>2</option><option ${prefs?.shift === '3' ? 'selected' : ''}>3</option></select></label><label>Domyślna maszyna<select name="defaultMachine"><option value="">— pierwsza z listy —</option>${(prefs?.machines || []).map((m) => `<option value="${esc(m)}" ${prefs?.defaultMachine === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label><label>Domyślna pojemność bobiny [m]<select name="defaultCapacity"><option value="0">— pierwsza z listy —</option>${(prefs?.capacities || []).map((v) => `<option value="${esc(v)}" ${Number(prefs?.defaultCapacity) === Number(v) ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label><label>Domyślna długość rolki [m]<select name="defaultLength"><option value="0">— pierwsza z listy —</option>${(prefs?.lengths || []).map((v) => `<option value="${esc(v)}" ${Number(prefs?.defaultLength) === Number(v) ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label><label>Domyślny typ papieru<select name="defaultPaper"><option value="">— pierwszy z listy —</option>${(prefs?.papers || []).map((v) => `<option value="${esc(v)}" ${prefs?.defaultPaper === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label></div></div><div class="config-group"><h3>Zmiany, prognoza i kontrola</h3><div class="local-config-grid"><label>Zmiany dziennie<input name="shiftsPerDay" type="number" min="1" max="3" step="1" value="${Number(prefs?.shiftsPerDay) || 1}"></label><label>Dni pracy (prognoza terminu)<select name="workDays"><option value="5" ${Number(prefs?.workDays || 5) === 5 ? 'selected' : ''}>Pn–Pt</option><option value="6" ${Number(prefs?.workDays) === 6 ? 'selected' : ''}>Pn–Sob</option><option value="7" ${Number(prefs?.workDays) === 7 ? 'selected' : ''}>Pn–Nd</option></select></label><label>Dni produkcji do prognozy<input name="fcWin" type="number" min="1" max="365" step="1" value="${Number(prefs?.fcWin) || 7}"></label><label>Resztka nieaktywna po [dniach]<input name="staleDays" type="number" min="1" max="365" step="1" value="${Number(prefs?.staleDays) || 7}"></label><label>Automatyczne wylogowanie po [min] (zapis ustawienia; logowanie demo nie wygasa)<input name="idleMin" type="number" min="0" max="1440" step="1" value="${Number(prefs?.idleMin) || 0}"></label><label>Godziny zmian 1, 2, 3 (HH:MM-HH:MM)<input name="shiftTimes" value="${esc((prefs.shiftTimes || ['06:00-14:00', '14:00-22:00', '22:00-06:00']).join(', '))}"></label><label>Przyczyny przestoju (po przecinku)<input name="downReasons" value="${esc((prefs?.downReasons || []).join(', '))}"></label><label>Próg zmiany „do sprawdzenia” [% normy] (0 = wyłączony)<input name="suspPct" type="number" min="0" max="100" step="1" value="${Number(prefs.suspPct ?? prefs?.suspPct ?? 60)}"></label><label>Firma w nagłówku raportu<input name="company" value="${esc(prefs?.company || '')}"></label><label>Stopka raportu<input name="footer" value="${esc(prefs?.footer || '')}"></label></div></div><button class="button">Zapisz konfigurację Bobiny</button></form></section><section class="panel online-panel" data-online-panel="log"><div class="online-section-head"><div><span class="online-kicker">HISTORIA</span><h2>Log operacji</h2></div><p>Do 500 ostatnich działań z tabel audytu.</p></div>${auditError ? `Odczyt logu wymaga wdrożenia migracji 010 w odizolowanym projekcie testowym.` : ``}<ul>${audit.map((a) => `<li><span><strong>${esc(new Date(a.created_at).toLocaleString('pl-PL'))} · ${esc(a.action)}</strong><small>konto ${esc(a.actor)} · obiekt ${esc(a.subject)} · ${esc(a.reason)}</small><details><summary>Dane przed i po</summary><pre>${esc(JSON.stringify({ before: a.before_data, after: a.after_data }, null, 2))}</pre></details></span></li>`).join('') || '<li>Brak zdarzeń audytowych.</li>'}</ul></section>`
     : ''
 }
</div>`;
    const batch = async (action, ids) => {
      if (!ids.length) return;
      const v = await editBobinaFields(action.label + ' · ' + ids.length + ' pozycji', [
        ...(action.kind === 'entry-delete' && can('bobina.correct')
          ? [
              {
                name: 'balance',
                label: 'Rozlicz korekty, jeśli stan stałby się ujemny',
                type: 'checkbox',
              },
            ]
          : []),
        ...(action.kind === 'order-due'
          ? [{ name: 'due', label: 'Nowy termin', type: 'date', required: true }]
          : []),
        { name: 'reason', label: 'Powód operacji grupowej', required: true },
      ]);
      if (!v) return;
      let ok = 0;
      const failures = [];
      for (const id of ids) {
        try {
          if (action.kind.startsWith('order')) {
            const o = orders.find((x) => x.id === id);
            if (!o) throw new Error('Brak zlecenia');
            if (action.kind === 'order-delete')
              await client.request('rpc/mes2_delete_order', {
                method: 'POST',
                body: { p_id: id, p_reason: v.reason },
              });
            else {
              const closed = action.kind === 'order-due' ? o.closed : action.kind === 'order-close';
              if (action.kind !== 'order-due' && o.closed === closed) {
                ok++;
                continue;
              }
              await client.request('rpc/mes2_update_order', {
                method: 'POST',
                body: {
                  p_id: id,
                  p_name: o.name,
                  p_target: o.target,
                  p_due:
                    action.kind === 'order-due'
                      ? v.dueUndecided
                        ? null
                        : v.due || null
                      : o.due || null,
                  p_closed: closed,
                  p_reason: v.reason,
                },
              });
            }
          } else if (action.kind === 'entry-delete')
            await client.request('rpc/mes2_delete_entry_balanced', {
              method: 'POST',
              body: { p_id: id, p_reason: v.reason, p_balance: !!v.balance },
            });
          else {
            const row = entries.find((x) => x.id === id);
            if (!row) throw new Error('Brak wpisu');
            await client.request('rpc/mes2_update_entry', {
              method: 'POST',
              body: {
                p_id: id,
                p_produced: row.produced,
                p_waste: action.kind === 'finish' ? 0 : row.waste || 0,
                p_done: action.kind === 'finish',
                p_reason: v.reason,
              },
            });
          }
          ok++;
        } catch (err) {
          failures.push(err.message);
        }
      }
      await draw(
        'Operacja grupowa: ' +
          ok +
          '/' +
          ids.length +
          '.' +
          (failures.length ? ' Błędy: ' + [...new Set(failures)].join('; ') : ' Zapisano.'),
      );
    };
    const orderRows = [...container.querySelectorAll('#order-list tr[data-order-row]')].filter(
      (x) => x.querySelector('[data-update-order]'),
    );
    mountBatchSelection(
      container.querySelector('[data-online-panel="orders"]'),
      orderRows,
      (r) => r.querySelector('[data-update-order]').dataset.updateOrder,
      [
        ...(canManageOrders
          ? [
              { kind: 'order-close', label: 'Zamknij zaznaczone' },
              { kind: 'order-open', label: 'Otwórz zaznaczone' },
              { kind: 'order-due', label: 'Zmień terminy' },
              { kind: 'order-delete', label: 'Usuń zaznaczone' },
            ]
          : []),
      ],
      batch,
    );
    const entryPanel = container.querySelector('[data-online-panel="entry"]');
    const newEntry = entryPanel?.querySelector('.bobina-entry-card');
    if (newEntry) entryPanel.querySelector('.online-list-tools')?.before(newEntry);
    const entryRows = [...container.querySelectorAll('#entry-list tr[data-entry-date]')];
    mountBatchSelection(
      container.querySelector('[data-online-panel="entry"]'),
      entryRows,
      (r) =>
        r.querySelector('[data-edit-entry],[data-delete-entry]')?.dataset.editEntry ||
        r.querySelector('[data-delete-entry]')?.dataset.deleteEntry,
      [
        ...(canManageEntries ? [{ kind: 'finish', label: 'Zakończ zaznaczone bobiny' }] : []),
        ...(canDeleteEntries ? [{ kind: 'entry-delete', label: 'Usuń zaznaczone wpisy' }] : []),
      ],
      batch,
    );
    container
      .querySelectorAll('[data-close-remnant]')
      .forEach((button) =>
        button.addEventListener('click', () =>
          batch({ kind: 'finish', label: 'Spisz resztki bobin' }, [button.dataset.closeRemnant]),
        ),
      );
    const remRows = [
      ...container.querySelectorAll('[data-online-panel="remnants"] tbody tr[data-remnant-id]'),
    ];
    mountBatchSelection(
      container.querySelector('[data-online-panel="remnants"]'),
      remRows,
      (r) => r.dataset.remnantId,
      canManageEntries ? [{ kind: 'finish', label: 'Spisz zaznaczone resztki' }] : [],
      batch,
    );
    const activateTab = (id) => {
      if (!tabDefs.some(([key]) => key === id)) id = tabDefs[0][0];
      activeTab = id;
      container
        .querySelectorAll('[data-tab]')
        .forEach((button) =>
          button.setAttribute('aria-selected', String(button.dataset.tab === id)),
        );
      container
        .querySelectorAll('[data-online-panel]')
        .forEach((panel) => (panel.hidden = panel.dataset.onlinePanel !== id));
    };
    container
      .querySelectorAll('[data-tab]')
      .forEach((button) => button.addEventListener('click', () => activateTab(button.dataset.tab)));
    activateTab(activeTab);
    const orderSearch = container.querySelector('#order-search'),
      orderList = container.querySelector('#order-list');
    orderSearch?.addEventListener('input', () => {
      const q = orderSearch.value.trim().toLocaleLowerCase('pl');
      orderList
        .querySelectorAll('tr[data-order-row]')
        .forEach(
          (li) =>
            (li.hidden = !(li.textContent + ' ' + (d.entrySearch || ''))
              .toLocaleLowerCase('pl')
              .includes(q)),
        );
    });
    const entryViewIds = [
      'entry-search',
      'online-entry-from',
      'online-entry-to',
      'online-entry-order',
      'online-entry-employee',
      'online-entry-machine',
      'online-entry-shift',
      'online-entry-paper',
      'online-entry-status',
      'online-entry-sort',
    ];
    for (const [id, value] of Object.entries(priorEntryView)) {
      const el = container.querySelector('#' + id);
      if (el) el.value = value;
    }
    const filterOnlineEntries = () => {
      const val = (id) => container.querySelector('#' + id)?.value || '',
        q = val('entry-search').trim().toLocaleLowerCase('pl'),
        from = val('online-entry-from'),
        to = val('online-entry-to'),
        order = val('online-entry-order'),
        employee = val('online-entry-employee'),
        machine = val('online-entry-machine'),
        shift = val('online-entry-shift'),
        sort = val('online-entry-sort') || 'added';
      const list = container.querySelector('#entry-list');
      if (!list) return;
      const rows = [...list.querySelectorAll('tr[data-entry-date]')],
        cmp = (a, b) => String(a || '').localeCompare(String(b || ''), 'pl', { numeric: true });
      rows.sort((a, b) => {
        const x = a.dataset,
          y = b.dataset;
        const primary =
          sort === 'date-desc'
            ? cmp(y.entryDate, x.entryDate)
            : sort === 'date-asc'
              ? cmp(x.entryDate, y.entryDate)
              : sort === 'order'
                ? cmp(x.entryOrderName, y.entryOrderName)
                : sort === 'employee'
                  ? cmp(x.entryEmployeeName, y.entryEmployeeName)
                  : 0;
        return primary || cmp(y.entryCreated, x.entryCreated) || cmp(y.entryId, x.entryId);
      });
      let shown = 0;
      for (const li of rows) {
        const d = li.dataset;
        li.hidden = !(
          (li.textContent + ' ' + (d.entrySearch || '')).toLocaleLowerCase('pl').includes(q) &&
          (!from || d.entryDate >= from) &&
          (!to || d.entryDate <= to) &&
          (!order || d.entryOrder === order) &&
          (!employee || d.entryEmployee === employee) &&
          (!machine || d.entryMachine === machine) &&
          (!shift || d.entryShift === shift) &&
          (!val('online-entry-paper') || d.entryPaper === val('online-entry-paper')) &&
          (!val('online-entry-status') || d.entryStatus === val('online-entry-status'))
        );
        if (!li.hidden) shown++;
        list.append(li);
      }
      const count = container.querySelector('#entry-visible-count');
      if (count) count.textContent = shown + ' z ' + rows.length + ' wpisów';
    };
    for (const id of entryViewIds) {
      const el = container.querySelector('#' + id);
      if (el) el.addEventListener(id === 'entry-search' ? 'input' : 'change', filterOnlineEntries);
    }
    container.querySelector('#entry-clear-filters')?.addEventListener('click', () => {
      for (const id of entryViewIds) {
        if (id === 'online-entry-sort') continue;
        const el = container.querySelector('#' + id);
        if (el) el.value = '';
      }
      filterOnlineEntries();
    });
    filterOnlineEntries();

    const persistPrefs = () => {
      try {
        localStorage.setItem(prefsKey, JSON.stringify({ calc: prefs.calc || {} }));
      } catch (e) {
        container.querySelector('#online-status').textContent =
          'Nie można zapisać kalkulatora w tej przeglądarce.';
      }
    };
    const savePlan = async (message) => {
      try {
        await client.request('rpc/mes2_save_bobina_plan', {
          method: 'POST',
          body: { p_plan: prefs.plan || {} },
        });
        await draw(message);
      } catch (err) {
        container.querySelector('#online-status').textContent = err.message;
      }
    };
    mountBobinaSettingsJson(container, {
      getSettings: () => ({
        config: remotePrefs?.config || {
          machines: prefs.machines || allMachines,
          shift: prefs.shift || '1',
        },
        shiftTimes: remotePrefs?.config?.shiftTimes,
        shiftThreshold: remotePrefs?.config?.suspPct,
      }),
      applySettings: async (data) => {
        if (!canConfigure) throw new Error('Brak uprawnień.');
        const config = { ...data.config };
        if (data.shiftTimes) config.shiftTimes = data.shiftTimes;
        if (data.shiftThreshold != null) config.suspPct = Number(data.shiftThreshold);
        await client.request('rpc/mes2_save_bobina_config', {
          method: 'POST',
          body: { p_config: config },
        });
        await draw();
      },
      notify: (message) => {
        container.querySelector('#online-status').textContent = message;
      },
    });
    container.querySelector('#online-config')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget),
        split = (n) =>
          String(f.get(n) || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        number = (n) => Number(f.get(n)),
        shiftTimes = split('shiftTimes');
      const config = {
        ...remotePrefs?.config,
        employees: split('employees'),
        machines: split('machines'),
        papers: split('papers'),
        capacities: split('capacities')
          .map(Number)
          .filter((x) => Number.isFinite(x) && x > 0),
        lengths: split('lengths')
          .map(Number)
          .filter((x) => Number.isFinite(x) && x > 0),
        norms: Object.fromEntries(
          String(f.get('norms') || '')
            .split(/[,\n]/)
            .map((x) => x.split('='))
            .filter((x) => x.length === 2 && x[0].trim() && Number(x[1]) > 0)
            .map(([m, n]) => [m.trim(), Number(n)]),
        ),
        waste: number('waste'),
        wasteAlert: number('wasteAlert'),
        reasons: split('reasons'),
        shift: String(f.get('shift')),
        defaultMachine: String(f.get('defaultMachine')),
        defaultCapacity: number('defaultCapacity'),
        defaultLength: number('defaultLength'),
        defaultPaper: String(f.get('defaultPaper')),
        shiftsPerDay: number('shiftsPerDay'),
        workDays: number('workDays'),
        fcWin: number('fcWin'),
        staleDays: number('staleDays'),
        idleMin: number('idleMin'),
        downReasons: split('downReasons'),
        suspPct: number('suspPct'),
        shiftTimes,
        company: String(f.get('company')).trim(),
        footer: String(f.get('footer')).trim(),
      };
      if (
        shiftTimes.length !== 3 ||
        shiftTimes.some((t) => !/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(t))
      ) {
        container.querySelector('#online-status').textContent = 'Sprawdź godziny trzech zmian.';
        return;
      }
      try {
        await client.request('rpc/mes2_save_bobina_config', {
          method: 'POST',
          body: { p_config: config },
        });
        await draw('Zapisano wspólną konfigurację Bobiny.');
      } catch (err) {
        container.querySelector('#online-status').textContent = err.message;
      }
    });
    container.querySelectorAll('[data-plan-add]').forEach((select) =>
      select.addEventListener('change', () => {
        const id = select.value,
          machine = select.dataset.planAdd;
        if (!id) return;
        prefs.plan = prefs.plan || {};
        prefs.plan[machine] = [...(prefs.plan[machine] || []), id];
        savePlan('Zapisano wspólną kolejkę Bobiny.');
      }),
    );
    container.querySelectorAll('[data-plan-move]').forEach((button) =>
      button.addEventListener('click', () => {
        const machine = button.dataset.planMove,
          index = Number(button.dataset.i),
          next = index + Number(button.dataset.d);
        prefs.plan = prefs.plan || {};
        const queue = [...(prefs.plan[machine] || [])];
        if (next < 0 || next >= queue.length) return;
        [queue[index], queue[next]] = [queue[next], queue[index]];
        prefs.plan[machine] = queue;
        savePlan('Zapisano wspólną kolejkę Bobiny.');
      }),
    );
    container.querySelectorAll('[data-plan-remove]').forEach((button) =>
      button.addEventListener('click', () => {
        const machine = button.dataset.planRemove,
          index = Number(button.dataset.i);
        prefs.plan = prefs.plan || {};
        prefs.plan[machine] = [...(prefs.plan[machine] || [])].filter((_, i) => i !== index);
        savePlan('Zapisano wspólną kolejkę Bobiny.');
      }),
    );
    container.querySelector('#online-cost')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget),
        v = Object.fromEntries([...f].map(([k, x]) => [k, Number(x)])),
        out = container.querySelector('#online-cost-result');
      if (
        Object.values(v).some((x) => !Number.isFinite(x) || x < 0) ||
        v.wastePct >= 100 ||
        v.margin >= 100 ||
        v.rolls <= 0
      ) {
        out.textContent =
          'Wpisz poprawne wartości; odpad i marża muszą być mniejsze niż 100%, a liczba rolek większa od zera.';
        return;
      }
      prefs.calc = v;
      persistPrefs();
      const kg = (((v.length * v.width) / 100) * v.gsm) / 1000,
        paper = (kg * v.price) / (1 - v.wastePct / 100),
        labor = (v.wage * v.people * v.hours) / v.rolls,
        other = v.core + v.pack + (v.energy * v.hours) / v.rolls,
        base = paper + labor + other,
        cost = base * (1 + v.overhead / 100),
        price = cost / (1 - v.margin / 100),
        money = (n) => `${n.toFixed(2).replace('.', ',')} zł`;
      out.innerHTML = `<p>Masa: ${(kg * 1000).toFixed(1)} g · Papier: ${money(paper)} · Robocizna: ${money(labor)} · Tuleja/opakowanie/energia: ${money(other)}</p><p><strong>Koszt rolki: ${money(cost)}</strong> · Cena przy marży: ${money(price)}</p>`;
    });
    container.querySelector('#online-cost-actual')?.addEventListener('click', () => {
      const out = container.querySelector('#online-cost-result'),
        form = container.querySelector('#online-cost');
      if (!entries.length) {
        out.textContent = 'Brak wpisów produkcyjnych w bazie firmowej.';
        return;
      }
      const shiftsN = new Set(entries.map((x) => JSON.stringify([x.day, x.shift, x.machine]))).size;
      if (sumProduced + sumWaste)
        form.elements.wastePct.value = ((sumWaste / (sumProduced + sumWaste)) * 100).toFixed(1);
      if (shiftsN) form.elements.rolls.value = Math.round(sumProduced / shiftsN);
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      out.insertAdjacentHTML(
        'beforeend',
        `<p>Podstawiono ${sumProduced} szt. i ${sumWaste} szt. odpadu z ${shiftsN} zmian.</p>`,
      );
    });
    container.querySelector('#online-import-file')?.addEventListener('change', async (e) => {
      const file = e.currentTarget.files?.[0],
        preview = container.querySelector('#online-import-preview'),
        submit = container.querySelector('#online-archive-import button');
      pendingArchive = null;
      if (submit) submit.disabled = true;
      if (!file) {
        preview.textContent = 'Wybierz archiwum JSON.';
        return;
      }
      try {
        if (file.size > 5 * 1024 * 1024) throw new Error('Plik przekracza limit 5 MB.');
        const archive = JSON.parse(await file.text()),
          payload = archive?.data || archive;
        if (!Array.isArray(payload?.orders) || !Array.isArray(payload?.entries))
          throw new Error('To nie jest rozpoznane archiwum Bobiny 1.0.');
        const names = [
          ...new Set(
            payload.entries
              .filter((x) => ['entry', 'shift', ''].includes(x.kind || 'entry'))
              .map((x) => String(x.employee || x.by || '').trim())
              .filter(Boolean),
          ),
        ].sort((a, b) => a.localeCompare(b, 'pl'));
        const pending = { archive, payload, names, usersLoaded: false };
        pendingArchive = pending;
        preview.textContent = `Plik odczytany: ${payload.orders.length} zleceń i ${payload.entries.length} pozycji. Pobieram listę aktywnych kont…`;
        const users = await client.request('rpc/mes2_bobina_import_members', {
          method: 'POST',
          body: {},
        });
        if (pendingArchive !== pending) return;
        pending.users = users;
        pending.usersLoaded = true;
        preview.innerHTML = `Archiwum: <strong>${payload.orders.length} zleceń</strong>, ${payload.entries.filter((x) => !x.kind || x.kind === 'entry').length} wpisów, ${payload.entries.filter((x) => x.kind === 'corr').length} korekt, ${payload.entries.filter((x) => x.kind === 'shift').length} zmian. Przypisz konta do pracowników archiwalnych:<div class="demo-form">${names.map((name, i) => `<label>${esc(name)}<select data-import-employee="${i}" required><option value="">Wybierz konto…</option>${users.map((u) => `<option value="${esc(u.user_id)}">${esc(u.email)} · ${esc(u.role || 'konto')}</option>`).join('')}</select></label>`).join('')}</div>`;
        if (!names.length)
          preview.insertAdjacentHTML(
            'beforeend',
            '<p>Archiwum nie zawiera nazw pracowników wymagających mapowania.</p>',
          );
        if (submit) submit.disabled = false;
      } catch (err) {
        pendingArchive = null;
        preview.textContent = `Nie udało się przygotować importu. Wybierz plik ponownie: ${err.message}`;
        e.currentTarget.value = '';
        if (submit) submit.disabled = true;
      }
    });
    container.querySelector('#online-archive-import')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const preview = container.querySelector('#online-import-preview');
      if (!pendingArchive) {
        preview.textContent = 'Najpierw wybierz poprawne archiwum.';
        return;
      }
      if (!pendingArchive.usersLoaded) {
        preview.textContent = 'Poczekaj, aż załadują się aktywne konta do mapowania.';
        return;
      }
      const submit = e.currentTarget.querySelector('button');
      const map = {};
      for (const [i, name] of pendingArchive.names.entries()) {
        const id = container.querySelector(`[data-import-employee="${i}"]`)?.value;
        if (!id) {
          preview.textContent = `Wybierz konto dla pracownika: ${name}.`;
          return;
        }
        map[name] = id;
      }
      if (
        !(await confirmAdminAction(
          `Zaimportować ${pendingArchive.payload.orders.length} zleceń i ${pendingArchive.payload.entries.length} pozycji do bazy Bobiny?`,
        ))
      )
        return;
      submit.disabled = true;
      preview.textContent = 'Importowanie archiwum…';
      try {
        const result = await client.request('rpc/mes2_import_bobina_archive', {
          method: 'POST',
          body: { p_archive: pendingArchive.archive, p_employee_map: map },
        });
        pendingArchive = null;
        try {
          await draw(
            `Import zakończony: ${result.orders} zleceń (w tym ${result.matchedOrders} już istniejących, bez zmiany ich danych), ${result.entries} wpisów, ${result.corrections} korekt, ${result.shifts} zmian i ${result.plannedMachines} kolejek. Pominięto ${result.skipped} wcześniej zaimportowanych wpisów.`,
          );
        } catch (renderError) {
          preview.textContent = `Import zapisany. Odśwież widok. ${renderError.message}`;
        }
      } catch (err) {
        submit.disabled = false;
        preview.textContent = `Import przerwany bez częściowego zapisu: ${err.message}`;
      }
    });
    container.querySelector('#online-export-json')?.addEventListener('click', () => {
      const payload = {
          format: 'Emburn MES Bobina test backup v1',
          exportedAt: new Date().toISOString(),
          role: member.role,
          orders,
          entries,
          shifts,
          stock,
          corrections,
        },
        url = URL.createObjectURL(
          new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
        ),
        a = document.createElement('a');
      a.href = url;
      a.download = 'bobina-test-kopia.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    container.querySelector('#online-status').textContent = message || '';
    bindModuleLogout(container);
    const bind = (id, resource, make) => {
      const form = container.querySelector(id);
      if (!form) return;
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const data = new FormData(form),
            body = make(data),
            isEntry = resource === 'rpc/mes2_add_bobina_entry';
          let shiftChange = null;
          if (isEntry) {
            const day = String(data.get('day')),
              machine = String(data.get('machine')).trim(),
              shift = Number(data.get('shift')),
              hours = Number(data.get('machineHours')),
              bounds = shiftBounds(day, shift, remotePrefs.config?.shiftTimes);
            const key = JSON.stringify([day, String(shift), machine]),
              current = Number(
                state.shifts.find((x) => x.key === key)?.hours ?? bounds?.duration ?? 8,
              );
            if (!bounds || !Number.isFinite(hours) || hours < 0.25 || hours > bounds.duration)
              throw new Error('Czas pracy musi mieścić się w długości zmiany.');
            if (Math.abs(hours - current) > 0.001) {
              if (!can('bobina.shift.add'))
                throw new Error('Brak uprawnienia do zmiany czasu pracy.');
              shiftChange = {
                p_day: day,
                p_shift: shift,
                p_machine: machine,
                p_hours: hours,
                p_confirmed: false,
              };
            }
          }
          const result = await client.request(resource, { method: 'POST', body });
          let shiftError = '';
          if (shiftChange) {
            try {
              await client.request('rpc/mes2_save_shift', { method: 'POST', body: shiftChange });
            } catch (err) {
              shiftError = err.message;
            }
          }

          if (resource === 'rpc/mes2_add_bobina_entry') {
            for (const id of [
              'entry-search',
              'online-entry-from',
              'online-entry-to',
              'online-entry-order',
              'online-entry-employee',
              'online-entry-machine',
              'online-entry-shift',
              'online-entry-paper',
              'online-entry-status',
              'online-entry-sort',
            ]) {
              const el = container.querySelector('#' + id);
              if (el) el.value = id === 'online-entry-sort' ? 'added' : '';
            }
            activeTab = 'entry';
          }
          await draw(
            resource === 'rpc/mes2_add_bobina_entry'
              ? 'Zapisano wpis. Numer bobiny: ' +
                  String(result).split('|').at(-1) +
                  '.' +
                  (shiftError
                    ? ' Nie zapisano czasu pracy: ' + shiftError + ' Ustaw go w zakładce Zmiany.'
                    : '')
              : 'Zapisano w bazie firmowej.',
          );
        } catch (err) {
          container.querySelector('#online-status').textContent = err.message;
        }
      });
    };
    const entryOrder = container.querySelector('#online-entry [name=order]');
    if (entryOrder)
      entryOrder.addEventListener('change', () => {
        const form = entryOrder.form,
          o = orders.find((x) => x.id === entryOrder.value);
        if (!o || form.elements.namedItem('bobbin').value) return;
        for (const [k, v] of Object.entries({
          paper: o.paper,
          capacity: o.capacity,
          length: o.roll_length,
        }))
          if (v) {
            if (k === 'paper') setPaperValue(form.elements.namedItem(k), v);
            else form.elements.namedItem(k).value = v;
          }
        form.elements.namedItem('capacity').dispatchEvent(new Event('input'));
      });
    const material = container.querySelector('#online-material');
    if (material) {
      material.elements.namedItem('id').onchange = () => {
        const order = orders.find((o) => o.id === material.elements.namedItem('id').value);
        if (!order) return;
        for (const [k, v] of Object.entries({
          paper: order.paper,
          capacity: order.capacity,
          length: order.roll_length,
          closed: String(order.closed),
        }))
          k === 'paper'
            ? setPaperValue(material.elements.namedItem(k), v)
            : (material.elements.namedItem(k).value = v ?? '');
      };
      material.onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(material);
        try {
          await client.request('rpc/mes2_update_order_material', {
            method: 'POST',
            body: {
              p_id: f.get('id'),
              p_paper: f.get('paper'),
              p_capacity: Number(f.get('capacity')),
              p_length: Number(f.get('length')),
              p_closed: f.get('closed') === 'true',
              p_reason: f.get('reason'),
            },
          });
          await draw('Zapisano materiał zlecenia.');
        } catch (err) {
          container.querySelector('#online-status').textContent = err.message;
        }
      };
    }
    const newDue = container.querySelector('#new-order-due'),
      newUndecided = container.querySelector('#new-order-undecided');
    if (newDue && newUndecided) {
      newUndecided.onchange = () => {
        newDue.disabled = newUndecided.checked;
        if (newUndecided.checked) newDue.value = '';
      };
      newUndecided.onchange();
    }
    bind('#online-order', 'rpc/mes2_create_order', (f) => ({
      p_kind: String(f.get('kind')),
      p_name: String(f.get('name')).trim(),
      p_target: Number(f.get('target')),
      p_due: String(f.get('due') || '') || null,
      p_paper: String(f.get('paper')).trim(),
      p_capacity: Number(f.get('capacity')),
      p_roll_length: Number(f.get('length')),
    }));
    container.querySelectorAll('[data-update-order]').forEach((button) =>
      button.addEventListener('click', async () => {
        const order = orders.find((o) => o.id === button.dataset.updateOrder);
        if (!order || !can('bobina.order.manage')) return;
        const saved = await editBobinaOrder(order, {
          papers: prefs.papers,
          capacities: prefs.capacities,
          lengths: prefs.lengths,
          made: canSeeSummary ? totalForOrder(state, order.id) : null,
          saveChange: (v) =>
            client.request('rpc/mes2_update_order', {
              method: 'POST',
              body: {
                p_id: order.id,
                p_name: v.name,
                p_target: Number(v.target),
                p_due: v.due || null,
                p_closed: order.closed,
                p_reason: v.reason,
                p_kind: v.kind,
                p_paper: v.paper,
                p_capacity: v.capacity,
                p_length: v.length,
              },
            }),
        });
        if (saved) await draw('Zapisano zmiany zlecenia i audyt.');
      }),
    );
    container.querySelectorAll('[data-toggle-order],[data-delete-order]').forEach((button) =>
      button.addEventListener('click', async () => {
        const deleting = !!button.dataset.deleteOrder,
          order = orders.find(
            (o) => o.id === (button.dataset.deleteOrder || button.dataset.toggleOrder),
          );
        if (!order || !can('bobina.order.manage')) return;
        const action = deleting
          ? 'Usuń zlecenie (historia zostanie zachowana)'
          : order.closed
            ? 'Otwórz zlecenie'
            : 'Zamknij zlecenie';
        const v = await editBobinaFields(action, [
          { name: 'reason', label: 'Powód operacji', required: true },
        ]);
        if (!v) return;
        try {
          await client.request(deleting ? 'rpc/mes2_delete_order' : 'rpc/mes2_update_order', {
            method: 'POST',
            body: deleting
              ? { p_id: order.id, p_reason: v.reason }
              : {
                  p_id: order.id,
                  p_name: order.name,
                  p_target: order.target,
                  p_due: order.due || null,
                  p_closed: !order.closed,
                  p_reason: v.reason,
                },
          });
          await draw(
            deleting
              ? 'Zlecenie usunięto z listy. Historia została zachowana.'
              : order.closed
                ? 'Zlecenie otwarto.'
                : 'Zlecenie zamknięto.',
          );
        } catch (err) {
          container.querySelector('#online-status').textContent = err.message;
        }
      }),
    );
    const entryForm = container.querySelector('#online-entry');
    if (entryForm) {
      const bobbinSelect = entryForm.elements.namedItem('bobbin'),
        remainingInput = entryForm.elements.namedItem('remaining'),
        producedInput = entryForm.elements.namedItem('produced'),
        doneInput = entryForm.elements.namedItem('done'),
        downtimeInput = entryForm.elements.namedItem('downMinutes');
      const numberInput = entryForm.elements.namedItem('bobbinNumber'),
        orderInput = entryForm.elements.namedItem('order'),
        dayInput = entryForm.elements.namedItem('day'),
        machineInput = entryForm.elements.namedItem('machine');
      let numberRequest = 0;
      const todayLocal = () => {
        const d = new Date();
        return [
          d.getFullYear(),
          String(d.getMonth() + 1).padStart(2, '0'),
          String(d.getDate()).padStart(2, '0'),
        ].join('-');
      };
      if (!dayInput.value) dayInput.value = todayLocal();
      const updateNumber = async () => {
        const request = ++numberRequest,
          chosen = bobbinSelect.value;
        for (const opt of bobbinSelect.options) {
          if (!opt.value) continue;
          const roll = openBobbins.find(
            (b) => b.bobbin === opt.value && b.orderId === opt.dataset.order,
          );
          opt.hidden =
            !roll || roll.orderId !== orderInput.value || roll.machine !== machineInput.value;
          opt.disabled = opt.hidden;
        }
        if (chosen && bobbinSelect.selectedOptions[0]?.disabled) bobbinSelect.value = '';
        if (bobbinSelect.value) {
          const parts = bobbinSelect.value.split('|');
          numberInput.value = parts.length === 4 ? parts[3] : bobbinSelect.value;
          return;
        }
        numberInput.value = '';
        numberInput.placeholder = 'Wybierz zlecenie, dzień i maszynę';
        if (!orderInput.value || !dayInput.value || !machineInput.value) return;
        numberInput.placeholder = 'Obliczanie indeksu…';
        try {
          const idx = await client.request('rpc/mes2_bobina_next_index', {
            method: 'POST',
            body: {
              p_order: orderInput.value,
              p_day: dayInput.value,
              p_machine: machineInput.value,
            },
          });
          if (request === numberRequest) {
            numberInput.value = idx == null ? '' : String(idx);
            numberInput.placeholder = idx == null ? 'Brak dostępnego zlecenia' : 'Indeks dzienny';
          }
        } catch (err) {
          if (request === numberRequest) numberInput.placeholder = 'Nie udało się obliczyć indeksu';
        }
      };
      for (const el of [orderInput, dayInput, machineInput, bobbinSelect])
        el.addEventListener('change', updateNumber);
      updateNumber();
      const shiftHours = () => {
        const key = JSON.stringify([
          entryForm.elements.namedItem('day').value,
          String(entryForm.elements.namedItem('shift').value),
          entryForm.elements.namedItem('machine').value.trim(),
        ]);
        return Number(
          state.shifts.find((x) => x.key === key)?.hours ??
            shiftBounds(
              entryForm.elements.namedItem('day').value,
              entryForm.elements.namedItem('shift').value,
              remotePrefs.config?.shiftTimes,
            )?.duration ??
            8,
        );
      };
      const hoursInput = entryForm.elements.namedItem('machineHours');
      const resetHours = () => {
        hoursInput.value = String(shiftHours());
        hoursInput.max = String(
          shiftBounds(
            entryForm.elements.namedItem('day').value,
            entryForm.elements.namedItem('shift').value,
            remotePrefs.config?.shiftTimes,
          )?.duration ?? 24,
        );
        hoursInput.dispatchEvent(new Event('input'));
      };
      const updateDowntimeLimit = () => {
        downtimeInput.max = String(Math.round((Number(hoursInput.value) || shiftHours()) * 60));
        downtimeInput.title = `Maksymalnie ${downtimeInput.max} min dla tej zmiany.`;
      };
      for (const field of ['day', 'machine', 'shift']) {
        entryForm.elements.namedItem(field).addEventListener('change', resetHours);
      }
      hoursInput.addEventListener('input', updateDowntimeLimit);
      if (!can('bobina.shift.add')) hoursInput.readOnly = true;
      resetHours();
      updateDowntimeLimit();
      const recomputeRemaining = () => {
        const opt = bobbinSelect.selectedOptions[0],
          capacity = Number(entryForm.elements.namedItem('capacity').value) || 0,
          length = Number(entryForm.elements.namedItem('length').value) || 0,
          available = opt?.value ? Number(opt.dataset.remaining) : capacity,
          waste = Number(entryForm.elements.namedItem('waste').value) || 0;
        entryForm.elements.namedItem('wasteMeters').value = String(waste * length);
        remainingInput.value =
          doneInput.value === 'true' || !length
            ? 0
            : Math.max(0, available - ((Number(producedInput.value) || 0) + waste) * length);
      };
      bobbinSelect.addEventListener('change', () => {
        const opt = bobbinSelect.selectedOptions[0];
        for (const [field, data] of [
          ['paper', 'paper'],
          ['capacity', 'capacity'],
          ['length', 'length'],
          ['remaining', 'remaining'],
        ])
          if (opt.dataset[data]) {
            if (field === 'paper')
              setPaperValue(entryForm.elements.namedItem(field), opt.dataset[data]);
            else entryForm.elements.namedItem(field).value = opt.dataset[data];
          }
        if (opt.dataset.order) entryForm.elements.namedItem('order').value = opt.dataset.order;
        if (opt.value) producedInput.value = '0';
        entryForm.elements.namedItem('bobbinNumber').value = opt.value || '';
        entryForm.elements.namedItem('bobbinNumber').readOnly = !!opt.value;
        recomputeRemaining();
      });
      for (const name of ['capacity', 'length', 'waste'])
        entryForm.elements.namedItem(name).addEventListener('input', recomputeRemaining);
      recomputeRemaining();
      producedInput.addEventListener('input', recomputeRemaining);
      producedInput.addEventListener('change', recomputeRemaining);
      doneInput.addEventListener('change', recomputeRemaining);
      bind('#online-entry', 'rpc/mes2_add_bobina_entry', (f) => {
        const orderId = String(f.get('order')),
          chosen = String(f.get('bobbin')).trim(),
          old = chosen && openBobbins.find((x) => x.bobbin === chosen && x.orderId === orderId);
        if (chosen && !old) throw new Error('Wybierz aktywną bobinę przypisaną do tego zlecenia.');
        const capacity = old?.capacity || Number(f.get('capacity')),
          length = old?.length || Number(f.get('length')),
          produced = Number(f.get('produced')),
          wasteInput = Number(f.get('waste')),
          downMinutes = Number(f.get('downMinutes')),
          day = String(f.get('day')),
          machine = String(f.get('machine')).trim(),
          selectedShift = String(f.get('shift')),
          hours = Number(f.get('machineHours'));
        if (
          !(capacity > 0 && length > 0) ||
          !Number.isSafeInteger(produced) ||
          produced < 0 ||
          !Number.isSafeInteger(wasteInput) ||
          wasteInput < 0 ||
          !Number.isSafeInteger(downMinutes) ||
          downMinutes < 0 ||
          downMinutes > Math.round(hours * 60)
        )
          throw new Error(
            `Sprawdź dane produkcji i przestój (maks. ${Math.round(hours * 60)} min dla tej zmiany).`,
          );
        const prefix = String(
            f.get('paper') ||
              orders.find((o) => o.id === orderId)?.paper ||
              orders.find((o) => o.id === orderId)?.name ||
              'Bobina',
          ).trim(),
          bobbin = old?.bobbin || '',
          history = state.entries.filter((e) => e.orderId === orderId && e.bobbin === bobbin),
          alreadyProduced = history.reduce(
            (sum, e) => sum + (Number(e.produced) || 0) + (Number(e.waste) || 0),
            0,
          ),
          expected = Math.floor(capacity / length),
          unfinished = Math.max(expected - alreadyProduced - produced - wasteInput, 0);
        if (alreadyProduced + produced + wasteInput > expected)
          throw new Error('Liczba sztuk przekracza pojemność tej bobiny.');
        const done = f.get('done') === 'true' || unfinished === 0,
          waste = done ? Math.max(wasteInput, expected - alreadyProduced - produced) : wasteInput,
          remaining = done
            ? 0
            : Math.max(0, (old?.remaining ?? capacity) - (produced + waste) * length);
        return {
          p_resume: old?.bobbin || null,
          p_entry: {
            order_id: orderId,
            day,
            machine,
            shift: Number(f.get('shift')),
            produced,
            paper: old?.paper || String(f.get('paper')).trim(),
            capacity,
            roll_length: length,
            waste,
            waste_reason: String(f.get('reason')).trim(),
            downtime_minutes: downMinutes,
            down_reason: String(f.get('downReason')).trim(),
            notes: String(f.get('notes')).trim(),
            done,
          },
        };
      });
    }
    mountOnlineShifts(container.querySelector('#online-shifts-root'), {
      entries,
      shifts,
      config: remotePrefs.config || {},
      paperField,
      can,
      client,
      refresh: draw,
      employeeName,
    });
    mountOnlineStock(container.querySelector('#online-stock-root'), {
      warehouse,
      config: remotePrefs.config || {},
      paperField,
      can,
      client,
      refresh: draw,
    });
    const correctionForm = container.querySelector('#online-correction');
    if (correctionForm) {
      correctionForm.elements.order.onchange = () => {
        correctionForm.elements.system.value = correctionForm.elements.order.value
          ? totalForOrder(state, correctionForm.elements.order.value)
          : '';
      };
      const action = async (kind, order, to, quantity, reason, note, id) => {
        try {
          await client.request('rpc/mes2_correction_action', {
            method: 'POST',
            body: {
              p_action: kind,
              p_order: order || null,
              p_to: to || null,
              p_quantity: quantity ?? null,
              p_reason: reason,
              p_note: note || '',
              p_id: id || null,
            },
          });
          await draw('Zapisano rozliczenie korekt.');
        } catch (err) {
          container.querySelector('#online-status').textContent = err.message;
        }
      };
      correctionForm.onsubmit = (e) => {
        e.preventDefault();
        const f = new FormData(correctionForm),
          order = f.get('order'),
          qty = Number(f.get('counted'));
        if (
          !order ||
          !Number.isSafeInteger(qty) ||
          qty < 0 ||
          qty === totalForOrder(state, order)
        ) {
          container.querySelector('#online-status').textContent =
            'Wybierz zlecenie i zmieniony stan faktyczny.';
          return;
        }
        action('count', order, null, qty, f.get('reason'), f.get('note'));
      };
      const transfer = container.querySelector('#online-transfer');
      transfer.onsubmit = (e) => {
        e.preventDefault();
        const f = new FormData(transfer),
          from = f.get('from'),
          to = f.get('to'),
          qty = Number(f.get('quantity'));
        if (
          !from ||
          from === to ||
          !Number.isSafeInteger(qty) ||
          qty < 1 ||
          qty > totalForOrder(state, from)
        ) {
          container.querySelector('#online-status').textContent =
            'Wybierz różne zlecenia i ilość do wysokości stanu źródłowego.';
          return;
        }
        action('transfer', from, to, qty, 'Transfer', f.get('note'));
      };
      container.querySelectorAll('[data-undo-correction]').forEach(
        (b) =>
          (b.onclick = async () => {
            const v = await editBobinaFields('Cofnij korektę', [
              {
                name: 'reason',
                label: 'Powód cofnięcia (transfer cofnie obie strony)',
                required: true,
              },
            ]);
            if (v) action('undo', null, null, null, v.reason, '', b.dataset.undoCorrection);
          }),
      );
    }
    mountOnlineReports(container.querySelector('#online-reports-root'), {
      state,
      canExport,
      resolveEmployee: employeeName,
      notify: (message) => {
        container.querySelector('#online-status').textContent = message;
      },
    });
    mountBobinaEntryEditor(container, {
      entries: entriesChronological,
      orders,
      employeeNames,
      config: prefs,
      client,
      refresh: draw,
      canSetStatus: member.role === 'admin' || member.role === 'owner',
    });
    container.querySelectorAll('[data-delete-entry]').forEach((button) =>
      button.addEventListener('click', async () => {
        const row = entries.find((x) => x.id === button.dataset.deleteEntry);
        if (!row || !can('bobina.entry.delete')) return;
        const v = await editBobinaFields('Usuń wpis produkcyjny', [
          { name: 'reason', label: 'Powód usunięcia', required: true },
          ...(can('bobina.correct')
            ? [
                {
                  name: 'balance',
                  label: 'Rozlicz istniejące korekty, jeśli stan stałby się ujemny',
                  type: 'checkbox',
                },
              ]
            : []),
        ]);
        if (!v) return;
        const reason = v.reason;
        try {
          await client.request('rpc/mes2_delete_entry_balanced', {
            method: 'POST',
            body: { p_id: row.id, p_reason: reason, p_balance: !!v.balance },
          });
          await draw('Usunięto wpis i zapisano audyt.');
        } catch (err) {
          container.querySelector('#online-status').textContent = err.message;
        }
      }),
    );
  }
  if (sharedSession.member) {
    member = sharedSession.member;
    permissions = sharedSession.permissions;
    draw().then(() => {
      if (container.querySelector('[data-production-module=\"bobina\"]'))
        installProductionRefresh(container, 'bobina', (safe) => draw('', safe));
    });
  } else login();
}
