import { shiftGroups } from './bobina-shifts.js?v=firmowe-20261223-18';
import { totalForOrder } from './bobina-reports.js';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const num = (v) => Number(v) || 0;
const day = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export function createBobinaSummary(state, config = {}) {
  const norms = Array.isArray(config.shiftNorms)
    ? config.shiftNorms
    : Object.entries(config.norms || {}).map(([machine, value]) => ({
        machine,
        paper: '',
        value: num(value),
      }));
  const all = state.entries.map((e) => ({
    date: e.date,
    shift: e.shift,
    machine: e.machine,
    produced: e.produced,
    downMinutes: e.downMinutes,
    paper: e.paper,
    employee: e.employee,
  }));
  const groups = new Map(
    shiftGroups({
      entries: all,
      shifts: state.shifts,
      shiftTimes: config.shiftTimes,
      shiftNorms: norms,
      shiftThreshold: config.suspPct ?? 60,
    }).map((g) => [g.key, g]),
  );
  function stats(rows) {
    const produced = rows.reduce((n, e) => n + num(e.produced), 0),
      waste = rows.reduce((n, e) => n + num(e.waste), 0);
    let effective = 0,
      equivalent = 0,
      standard = 0,
      normHours = 0,
      eligible = 0;
    const portions = new Map();
    for (const e of rows) {
      const k = JSON.stringify([e.date, String(e.shift), e.machine]),
        p = portions.get(k) || { produced: 0, standard: 0, missing: false };
      p.produced += num(e.produced);
      const specific = norms.find((n) => n.machine === e.machine && n.paper && n.paper === e.paper),
        general = norms.find((n) => n.machine === e.machine && !n.paper),
        norm = num(specific?.value || general?.value);
      if (norm > 0) p.standard += num(e.produced) / norm;
      else p.missing = true;
      portions.set(k, p);
    }
    for (const [k, p] of portions) {
      const g = groups.get(k);
      if (!g || g.flag) continue;
      const share = g.produced ? p.produced / g.produced : 1;
      eligible += p.produced;
      effective += g.effective * share;
      equivalent += g.bounds.duration ? (g.effective * share) / g.bounds.duration : 0;
      if (!p.missing) {
        standard += p.standard;
        normHours += g.effective * share;
      }
    }
    return {
      days: new Set(rows.map((e) => e.date).filter(Boolean)).size,
      shifts: new Set(rows.map((e) => JSON.stringify([e.date, e.shift]))).size,
      entries: rows.length,
      produced,
      waste,
      wastePct: produced + waste ? (100 * waste) / (produced + waste) : 0,
      rate: effective ? eligible / effective : null,
      average: equivalent ? eligible / equivalent : null,
      norm: normHours ? (100 * standard) / normHours : null,
      done: rows.filter((e) => e.done === 'TAK').length,
      people: new Set(rows.map((e) => e.employee).filter(Boolean)).size,
      wasteM: rows.reduce((n, e) => n + num(e.waste) * num(e.length), 0),
      wasteB: rows.reduce(
        (n, e) => n + (num(e.capacity) > 0 ? (num(e.waste) * num(e.length)) / num(e.capacity) : 0),
        0,
      ),
    };
  }
  return {
    stats,
    forecast(order, now = new Date()) {
      const rows = state.entries.filter((e) => e.orderId === order.id),
        made = totalForOrder(state, order.id),
        left = Math.max(0, num(order.target) - made);
      if (!left) return 'Zrealizowane';
      const days = new Map();
      for (const e of rows) if (e.date) days.set(e.date, (days.get(e.date) || 0) + num(e.produced));
      const recent = [...days.keys()]
          .sort()
          .slice(-Math.max(1, Math.min(365, num(config.fcWin) || 7))),
        pace = recent.length ? recent.reduce((n, d) => n + days.get(d), 0) / recent.length : 0;
      if (!pace) return 'Brak danych do prognozy';
      const count = Math.ceil(left / pace);
      if (count > 2000) return 'Powyżej 5 lat';
      const date = new Date(now);
      date.setHours(12, 0, 0, 0);
      if (days.has(day(date))) date.setDate(date.getDate() + 1);
      const workDays = [5, 6, 7].includes(num(config.workDays)) ? num(config.workDays) : 5;
      let remaining = count;
      while (remaining > 0) {
        const d = date.getDay();
        if (workDays === 7 || (d >= 1 && d <= workDays)) remaining--;
        if (remaining) date.setDate(date.getDate() + 1);
      }
      return (
        'ok. ' +
        date.toLocaleDateString('pl-PL') +
        ' (' +
        date.toLocaleDateString('pl-PL', { weekday: 'short' }) +
        ') · `' +
        Math.round(pace) +
        ' szt./dzień · ' +
        count +
        ' dni rob.' +
        (recent.length < 3 ? ' · mało danych (' + recent.length + ' dni)' : '')
      );
    },
  };
}
export function renderBobinaSummary(state, orders, config = {}) {
  const summary = createBobinaSummary(state, config),
    wastePct = Math.max(0, Math.min(95, Number(config.waste ?? 1)));
  const fmt = (v, d = 0) => (v == null ? '—' : Number(v).toFixed(d));
  const tiles = (values) =>
    values
      .map(([label, value]) => '<span>' + esc(label) + '<strong>' + esc(value) + '</strong></span>')
      .join('');
  const metrics = (s) => [
    ['Dni produkcji', s.days],
    ['Ilość zmian', s.shifts],
    ['Liczba wpisów', s.entries],
    ['Wykonane sztuki', s.produced],
    ['Odpad w sztukach', s.waste],
    ['Odpad %', fmt(s.wastePct, 1)],
    ['Wydajność [szt./h]', fmt(s.rate, 1)],
    ['Średnio / pełną zmianę', fmt(s.average, 1)],
    ['% normy', s.norm == null ? '—' : fmt(s.norm) + '%'],
    ['Bobiny zakończone', s.done],
    ['Ilość osób', s.people],
    ['Odpad w metrach', fmt(s.wasteM, 1)],
    ['Odpad w bobinach', fmt(s.wasteB, 2)],
  ];
  const cards = orders
    .map((o) => {
      const rows = state.entries.filter((e) => e.orderId === o.id),
        s = summary.stats(rows),
        made = totalForOrder(state, o.id),
        left = Math.max(0, num(o.target) - made),
        pct = o.target ? Math.min(100, Math.max(0, (made / num(o.target)) * 100)) : 0;
      const last = [...rows].reverse().find((e) => e.capacity > 0 && e.length > 0),
        cap = num(o.capacity) || num(last?.capacity),
        len = num(o.roll_length) || num(last?.length),
        per = len > 0 ? Math.floor(cap / len) * (1 - wastePct / 100) : 0;
      const papers = new Map();
      for (const e of rows)
        if (e.paper) papers.set(e.paper, (papers.get(e.paper) || 0) + num(e.produced));
      const alert = num(config.wasteAlert);
      return `<article class="summary-order-card"><div class="summary-order-head"><div><span class="online-kicker">${o.closed ? 'ZAMKNIĘTE' : 'ZLECENIE'}</span><h3>${esc(o.name)}</h3></div><strong>${pct.toFixed(0)}%</strong></div>
  <div class="online-progress"><i style="width:${pct}%"></i></div><p class="summary-order-line"><b>${made}</b> / ${esc(o.target)} szt. · pozostało <b>${left}</b> szt. · prognoza ${per ? Math.ceil(left / per) + ' bobin (odpad ' + wastePct + '%)' : '—'}</p>
  <p><b>Prognoza zakończenia:</b> ${esc(o.closed ? 'Zamknięte' : summary.forecast(o))}</p>
  ${papers.size ? '<p class="panel-note">Typy papieru: ' + esc([...papers].map(([p, n]) => p + ': ' + n + ' szt.').join(', ')) + '</p>' : ''}
  ${alert > 0 && s.wastePct > alert ? '<p class="panel-note remnant-old">Odpad przekracza próg ' + alert + '%.</p>' : ''}
  <div class="summary-order-stats">${tiles(metrics(s))}</div></article>`;
    })
    .join('');
  const machines = [...new Set(state.entries.map((e) => e.machine).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pl'),
  );
  return `<section class="panel online-panel" data-online-panel="summary"><div class="online-section-head"><div><span class="online-kicker">WYNIKI</span><h2>Podsumowanie</h2></div><p>Produkcja, odpady i realizacja zleceń.</p></div>
 <div class="summary-metrics">${tiles(metrics(summary.stats(state.entries)))}</div>
 <section class="summary-section"><h3>Statystyki wg maszyn</h3><div class="table-wrap"><table><thead><tr><th>Maszyna</th><th>Dni</th><th>Zmiany</th><th>Wpisy</th><th>Wykonano</th><th>Odpad</th><th>szt./h</th><th>% normy</th></tr></thead><tbody>
 ${
   machines
     .map((m) => {
       const s = summary.stats(state.entries.filter((e) => e.machine === m));
       return `<tr><td>${esc(m)}</td><td>${s.days}</td><td>${s.shifts}</td><td>${s.entries}</td><td>${s.produced}</td><td>${s.waste}</td><td>${fmt(s.rate, 1)}</td><td>${s.norm == null ? '—' : fmt(s.norm) + '%'}</td></tr>`;
     })
     .join('') || '<tr><td colspan="8">Brak danych.</td></tr>'
 }</tbody></table></div></section>
 <section class="summary-section"><h3>Realizacja i prognoza zleceń</h3><div class="summary-order-list">${cards || '<p>Brak zleceń.</p>'}</div></section></section>`;
}
