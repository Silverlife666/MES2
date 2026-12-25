import { reportGroups, reportPeriod } from './bobina-report-layouts.js?v=mes2-38';
import { exportReport } from './bobina-export.js?v=mes2-38';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const id = () =>
  globalThis.crypto?.randomUUID?.() || `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const corrections = (state) => (Array.isArray(state.corrections) ? state.corrections : []);
export function totalForOrder(state, orderId) {
  return (
    state.entries
      .filter((e) => e.orderId === orderId)
      .reduce((n, e) => n + (Number(e.produced) || 0), 0) +
    corrections(state)
      .filter((c) => c.orderId === orderId)
      .reduce((n, c) => n + (Number(c.delta) || 0), 0)
  );
}
const options = (orders) =>
  '<option value="">Wybierz…</option>' +
  orders.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('');

export function mountReports(root, getState, commit, refresh, allowed) {
  const state = getState(),
    orders = state.orders,
    list = corrections(state);
  root.innerHTML = `<section class="panel"><h2>Materiał zlecenia i status</h2><form id="material-form" class="demo-form"><label>Zlecenie<select name="orderId" required>${options(orders)}</select></label><label>Typ papieru<input name="paper" maxlength="100"></label><label>Pojemność bobiny [m]<input name="capacity" type="number" min="0" step="any"></label><label>Długość rolki [m]<input name="length" type="number" min="0" step="any"></label><label>Status<select name="closed"><option value="no">Otwarte</option><option value="yes">Zamknięte</option></select></label><button class="button">Zapisz materiał</button></form></section>
  <section class="panel"><h2>Korekta stanu wykonanych rolek</h2><p class="panel-note">Korekta jest osobnym zapisem i zmienia wynik zlecenia; nie zmienia pierwotnych wpisów produkcji. Dane są wyłącznie lokalne.</p><form id="correction-form" class="demo-form"><label>Zlecenie<select name="orderId" required>${options(orders)}</select></label><label>Stan według systemu<input name="system" readonly></label><label>Stan faktyczny [szt.]<input name="counted" type="number" min="0" step="1" required></label><label>Powód<select name="reason"><option>Inwentaryzacja</option><option>Błąd zliczenia</option><option>Pomyłka we wpisie</option><option>Inne</option></select></label><label>Uwaga<input name="note" maxlength="200"></label><button class="button">Zapisz korektę</button></form><div class="table-wrap"><table><thead><tr><th>Data</th><th>Zlecenie</th><th>System → stan</th><th>Różnica</th><th>Powód</th><th>Uwaga</th><th></th></tr></thead><tbody>${
    [...list]
      .reverse()
      .map(
        (c) =>
          `<tr><td>${esc(c.date)}</td><td>${esc(orders.find((o) => o.id === c.orderId)?.name || '—')}</td><td>${esc(c.before)} → ${esc(c.counted)}</td><td>${c.delta > 0 ? '+' : ''}${esc(c.delta)}</td><td>${esc(c.reason)}</td><td>${esc(c.note)}</td><td><button type="button" data-correction="${esc(c.id)}">${c.transferId ? 'Cofnij transfer' : 'Usuń'}</button></td></tr>`,
      )
      .join('') || '<tr><td colspan="7">Brak korekt.</td></tr>'
  }</tbody></table></div></section>
  <section class="panel"><h2>Transfer rolek między zleceniami</h2><p class="panel-note">Transfer tworzy dwie powiązane korekty. Ten test nie sprawdza stanu pakowania (WIP).</p><form id="transfer-form" class="demo-form"><label>Ze zlecenia<select name="from" required>${options(orders)}</select></label><label>Na zlecenie<select name="to" required>${options(orders)}</select></label><label>Ilość [szt.]<input name="quantity" type="number" min="1" step="1" required></label><label>Uwaga<input name="note" maxlength="150"></label><button class="button">Przenieś w teście</button></form></section>
  <section class="panel"><h2>Raport testowy i eksport CSV</h2><form id="report-form" class="demo-form"><label>Zlecenie<select name="orderId"><option value="">Wszystkie zlecenia</option>${orders.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label><label>Okres<select name="period"><option value="all">Cały okres</option><option value="w0">Bieżący tydzień</option><option value="w1">Poprzedni tydzień</option><option value="m0">Bieżący miesiąc</option><option value="m1">Poprzedni miesiąc</option><option value="q0">Bieżący kwartał</option><option value="q1">Poprzedni kwartał</option><option value="custom">Własny zakres dat</option></select></label><label>Od<input type="date" name="from"></label><label>Do<input type="date" name="to"></label><label>Grupuj według<select name="group"><option value="orderId">Z podziałem na zlecenia</option><option value="all">Zbiorczy</option><option value="employee">Pracownika</option><option value="paper">Papieru</option><option value="machine">Maszyny</option></select></label><button class="button" type="submit">Pokaż raport</button><button type="button" id="report-csv">Pobierz CSV</button><button type="button" data-format="pdf">PDF</button><button type="button" data-format="xlsx">XLSX</button><button type="button" data-format="xml">XML</button></form><p class="panel-note">Sumy wpisów są oddzielone od korekt. Eksport CSV zawiera wpisy oraz korekty z wybranego okresu.</p><div id="report-output" aria-live="polite"></div></section>`;
  const warn = (msg) => {
    root.querySelector('#report-output').textContent = msg;
  };
  const form = root.querySelector('#material-form');
  form.querySelector('[name=orderId]').addEventListener('change', () => {
    const o = getState().orders.find((x) => x.id === form.elements.namedItem('orderId').value);
    for (const k of ['paper', 'capacity', 'length'])
      form.elements.namedItem(k).value = o?.[k] || '';
    form.elements.namedItem('closed').value = o?.closed ? 'yes' : 'no';
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!allowed()) return;
    const f = new FormData(form),
      o = getState().orders.find((x) => x.id === f.get('orderId')),
      capacity = Number(f.get('capacity')),
      length = Number(f.get('length'));
    if (
      !o ||
      ![capacity, length].every((x) => Number.isFinite(x) && x >= 0) ||
      (capacity > 0 && length > capacity)
    ) {
      warn('Sprawdź materiał zlecenia.');
      return;
    }
    if (
      commit({
        ...getState(),
        orders: getState().orders.map((x) =>
          x.id === o.id
            ? {
                ...x,
                paper: String(f.get('paper')).trim(),
                capacity,
                length,
                closed: f.get('closed') === 'yes',
              }
            : x,
        ),
      })
    )
      refresh('Zapisano materiał testowy.');
  });
  const cf = root.querySelector('#correction-form');
  cf.elements.orderId.addEventListener('change', () => {
    cf.elements.system.value = cf.elements.orderId.value
      ? totalForOrder(getState(), cf.elements.orderId.value)
      : '';
  });
  cf.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!allowed()) return;
    const f = new FormData(cf),
      orderId = String(f.get('orderId')),
      cnt = Number(f.get('counted')),
      before = totalForOrder(getState(), orderId),
      delta = cnt - before;
    if (
      !getState().orders.some((x) => x.id === orderId) ||
      !Number.isSafeInteger(cnt) ||
      cnt < 0 ||
      !delta
    ) {
      warn('Wybierz zlecenie i zmieniony, nieujemny stan całkowity.');
      return;
    }
    const c = {
      id: id(),
      date: today(),
      orderId,
      before,
      counted: cnt,
      delta,
      reason: String(f.get('reason')),
      note: String(f.get('note')).trim(),
    };
    if (commit({ ...getState(), corrections: [...corrections(getState()), c] }))
      refresh('Dodano korektę testową.');
  });
  root.querySelector('#transfer-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!allowed()) return;
    const f = new FormData(e.currentTarget),
      a = String(f.get('from')),
      b = String(f.get('to')),
      n = Number(f.get('quantity')),
      s = getState();
    if (
      !a ||
      !b ||
      a === b ||
      !s.orders.some((o) => o.id === a) ||
      !s.orders.some((o) => o.id === b) ||
      !Number.isSafeInteger(n) ||
      n < 1 ||
      n > totalForOrder(s, a)
    ) {
      warn('Wybierz różne zlecenia i ilość nie większą od stanu źródłowego.');
      return;
    }
    if (!confirm('Przenieść rolki w lokalnym teście? Stan WIP pakowania nie jest sprawdzany.'))
      return;
    const transferId = id(),
      note = String(f.get('note')).trim(),
      pair = [
        [a, -n],
        [b, n],
      ].map(([orderId, delta]) => {
        const before = totalForOrder(s, orderId);
        return {
          id: id(),
          date: today(),
          orderId,
          before,
          counted: before + delta,
          delta,
          reason: 'Transfer',
          note,
          transferId,
        };
      });
    if (commit({ ...s, corrections: [...corrections(s), ...pair] }))
      refresh('Wykonano transfer testowy.');
  });
  root.querySelectorAll('[data-correction]').forEach((button) =>
    button.addEventListener('click', () => {
      if (!allowed()) return;
      const s = getState(),
        c = corrections(s).find((x) => x.id === button.dataset.correction);
      if (
        !c ||
        !confirm(c.transferId ? 'Cofnąć obie strony transferu?' : 'Usunąć korektę testową?')
      )
        return;
      const remove = (x) => (c.transferId ? x.transferId === c.transferId : x.id === c.id);
      if (commit({ ...s, corrections: corrections(s).filter((x) => !remove(x)) }))
        refresh('Usunięto korektę testową.');
    }),
  );
  const rf = root.querySelector('#report-form');
  rf.elements.namedItem('period').addEventListener('change', () => {
    const r = reportPeriod(rf.elements.namedItem('period').value);
    if (r) {
      rf.elements.namedItem('from').value = r.from;
      rf.elements.namedItem('to').value = r.to;
    }
  });
  for (const name of ['from', 'to'])
    rf.elements.namedItem(name).addEventListener('change', () => {
      rf.elements.namedItem('period').value = 'custom';
    });
  function report(download) {
    if (!allowed()) return;
    const f = new FormData(rf),
      orderId = String(f.get('orderId')),
      from = String(f.get('from')),
      to = String(f.get('to')),
      group = String(f.get('group'));
    if (from && to && from > to) {
      warn('Data początkowa jest późniejsza od końcowej.');
      return;
    }
    const s = getState(),
      filter = (x) =>
        (!orderId || x.orderId === orderId) && (!from || x.date >= from) && (!to || x.date <= to),
      es = s.entries.filter(filter),
      cs = corrections(s).filter(filter),
      groups = reportGroups(s, es, group);
    root.querySelector('#report-output').innerHTML =
      `<p>Wpisy: ${es.length} · Korekty: ${cs.length} · Suma korekt: ${cs.reduce((n, x) => n + x.delta, 0)} szt.</p><table><thead><tr><th>Grupa</th><th>Wykonano z wpisów</th><th>Odpad</th></tr></thead><tbody>${groups.map((v) => `<tr><td>${esc(v.label)}</td><td>${v.produced}</td><td>${v.waste}</td></tr>`).join('') || '<tr><td colspan="3">Brak wpisów.</td></tr>'}</tbody></table>`;
    if (download) {
      const q = (x) =>
          '"' +
          String(x ?? '')
            .replace(/^[\t\r\n ]*[=+@-]/, "'$&")
            .replace(/"/g, '""') +
          '"',
        name = (x) => s.orders.find((o) => o.id === x.orderId)?.name || '',
        rows = [
          [
            'Rodzaj',
            'Data',
            'Zlecenie',
            'Pracownik',
            'Maszyna',
            'Papier',
            'Wykonano',
            'Odpad',
            'Korekta',
            'Powód',
            'Uwagi',
          ],
          ...es.map((x) => [
            'Wpis',
            x.date,
            name(x),
            x.employee,
            x.machine,
            x.paper,
            x.produced,
            x.waste,
            '',
            x.reason,
            x.notes,
          ]),
          ...cs.map((x) => [
            'Korekta',
            x.date,
            name(x),
            '',
            '',
            '',
            '',
            '',
            x.delta,
            x.reason,
            x.note,
          ]),
        ];
      const blob = new Blob(['\ufeff' + rows.map((row) => row.map(q).join(';')).join('\r\n')], {
          type: 'text/csv;charset=utf-8',
        }),
        url = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = url;
      a.download = 'bobina-raport-test.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
  root.querySelectorAll('[data-format]').forEach((button) =>
    button.addEventListener('click', async () => {
      if (!allowed()) return;
      try {
        const f = new FormData(rf);
        await exportReport(button.dataset.format, getState(), Object.fromEntries(f));
      } catch (error) {
        warn(error.message || 'Nie udało się wyeksportować raportu.');
      }
    }),
  );
  rf.addEventListener('submit', (e) => {
    e.preventDefault();
    report(false);
  });
  root.querySelector('#report-csv').addEventListener('click', () => report(true));
}
