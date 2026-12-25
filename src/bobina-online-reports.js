import { reportPeriod, reportGroups } from './bobina-report-layouts.js';
import { exportReport } from './bobina-export.js?v=firmowe-20261223-18';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
function saveCsv(state, f) {
  const within = (x) =>
    (!f.orderId || x.orderId === f.orderId) &&
    (!f.from || x.date >= f.from) &&
    (!f.to || x.date <= f.to);
  const name = (id) => state.orders.find((o) => o.id === id)?.name || '';
  const rows = [
    [
      'Rodzaj',
      'Data',
      'Zlecenie',
      'Pracownik',
      'Maszyna',
      'Papier',
      'Zmiana',
      'Wykonano',
      'Odpad',
      'Korekta',
      'Powód',
    ],
    ...state.entries
      .filter(within)
      .map((e) => [
        'Wpis',
        e.date,
        name(e.orderId),
        e.employee,
        e.machine,
        e.paper,
        e.shift,
        e.produced,
        e.waste,
        '',
        e.reason,
      ]),
    ...(state.corrections || [])
      .filter(within)
      .map((c) => ['Korekta', c.date, name(c.orderId), '', '', '', '', '', '', c.delta, c.reason]),
  ];
  const q = (v) => {
    let s = String(v ?? '');
    if (/^[\t\r\n ]*[=+@-]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(q).join(';')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = 'bobina-raport.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function mountOnlineReports(
  root,
  { state, canExport, notify, resolveEmployee = (id) => id },
) {
  const active = new Set(state.orders.filter((o) => !o.deleted).map((o) => o.id));
  const data = {
    ...state,
    orders: state.orders.filter((o) => active.has(o.id)),
    entries: state.entries
      .filter((e) => active.has(e.orderId))
      .map((e) => ({ ...e, employee: resolveEmployee(e.employee) })),
    corrections: (state.corrections || []).filter((c) => active.has(c.orderId)),
  };
  root.innerHTML = `<section class="panel"><h2>Raport i eksport</h2>
 <form id="online-report-form" class="demo-form report-form">
 <label>Zlecenie<select name="orderId"><option value="">Wszystkie zlecenia</option>${data.orders.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label>
 <label>Okres<select name="period"><option value="all">Cały okres</option><option value="w0">Bieżący tydzień</option><option value="w1">Poprzedni tydzień</option><option value="m0">Bieżący miesiąc</option><option value="m1">Poprzedni miesiąc</option><option value="q0">Bieżący kwartał</option><option value="q1">Poprzedni kwartał</option><option value="custom">Własny zakres dat</option></select></label>
 <label>Od<input type="date" name="from"></label><label>Do<input type="date" name="to"></label>
 <label>Grupuj według<select name="group"><option value="orderId">Z podziałem na zlecenia</option><option value="all">Zbiorczy</option><option value="employee">Pracownika</option><option value="paper">Papieru</option><option value="machine">Maszyny</option></select></label>
 <button class="button" type="submit">Pokaż raport</button>
 ${canExport ? `<div class="report-exports"><button class="button" type="button" data-format="csv">Pobierz CSV</button><button class="button" type="button" data-format="pdf">PDF</button><button class="button" type="button" data-format="xlsx">XLSX</button><button class="button" type="button" data-format="xml">XML</button></div>` : '<p>Brak uprawnienia do eksportu.</p>'}
 </form><p class="panel-note">Sumy wpisów są oddzielone od korekt. Eksport obejmuje wybrany okres.</p><div id="report-online-output" aria-live="polite"></div></section>`;
  const form = root.querySelector('form'),
    out = root.querySelector('#report-online-output'),
    fields = form.elements;
  fields.period.onchange = () => {
    const r = reportPeriod(fields.period.value);
    if (r) {
      fields.from.value = r.from;
      fields.to.value = r.to;
    }
  };
  for (const field of [fields.from, fields.to])
    field.onchange = () => {
      fields.period.value = 'custom';
    };
  function filters() {
    const f = Object.fromEntries(new FormData(form));
    if (f.from && f.to && f.from > f.to)
      throw new Error('Data początkowa jest późniejsza od końcowej.');
    return f;
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      const f = filters(),
        within = (x) =>
          (!f.orderId || x.orderId === f.orderId) &&
          (!f.from || x.date >= f.from) &&
          (!f.to || x.date <= f.to),
        entries = data.entries.filter(within),
        corr = data.corrections.filter(within),
        groups = reportGroups(data, entries, f.group);
      out.innerHTML = `<h3>Podgląd raportu</h3><p>Wpisy: ${entries.length} · Korekty: ${corr.length} · Suma korekt: ${corr.reduce((n, c) => n + Number(c.delta || 0), 0)} szt.</p><div class="table-wrap"><table><thead><tr><th>Grupa</th><th>Wykonano z wpisów</th><th>Odpad</th></tr></thead><tbody>
 ${groups.map((g) => `<tr><td>${esc(g.label)}</td><td>${g.produced}</td><td>${g.waste}</td></tr>`).join('') || '<tr><td colspan="3">Brak wpisów w wybranym okresie.</td></tr>'}</tbody></table></div>`;
    } catch (err) {
      out.textContent = err.message;
    }
  };
  root.querySelectorAll('[data-format]').forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          const f = filters();
          if (b.dataset.format === 'csv') saveCsv(data, f);
          else await exportReport(b.dataset.format, data, f);
        } catch (err) {
          out.textContent = err.message;
          notify?.(err.message);
        }
      }),
  );
}
