import { shiftGroups } from './bobina-shifts.js?v=mes2-39';
export const reportLayouts = {
  orderId: 'Według zleceń',
  all: 'Zbiorczy',
  employee: 'Według pracowników',
  paper: 'Według papieru',
  machine: 'Według maszyn',
};
export function reportPeriod(kind, now = new Date()) {
  if (kind === 'all') return { from: '', to: '' };
  const y = now.getFullYear(),
    m = now.getMonth(),
    day = now.getDate(),
    base = new Date(y, m, day),
    format = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let start, end;
  if (kind === 'w0' || kind === 'w1') {
    start = new Date(y, m, day - ((base.getDay() + 6) % 7) - (kind === 'w1' ? 7 : 0));
    end = new Date(start);
    end.setDate(end.getDate() + 6);
  } else if (kind === 'm0' || kind === 'm1') {
    start = new Date(y, m - (kind === 'm1' ? 1 : 0), 1);
    end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
  } else if (kind === 'q0' || kind === 'q1') {
    start = new Date(y, Math.floor(m / 3) * 3 - (kind === 'q1' ? 3 : 0), 1);
    end = new Date(start.getFullYear(), start.getMonth() + 3, 0);
  } else return null;
  return { from: format(start), to: format(end) };
}
export function reportGroups(state, entries, layout) {
  if (!(layout in reportLayouts)) layout = 'orderId';
  const map = new Map();
  for (const e of entries) {
    const key =
      layout === 'all'
        ? 'Wszystkie wpisy'
        : layout === 'orderId'
          ? state.orders.find((o) => o.id === e.orderId)?.name || 'Nieznane'
          : e[layout] || 'Nie określono';
    const g = map.get(key) || { label: key, produced: 0, waste: 0, entries: [] };
    g.produced += Number(e.produced) || 0;
    g.waste += Number(e.waste) || 0;
    g.entries.push(e);
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, 'pl'));
}
export function isoWeek(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return 'Nie określono';
  const d = new Date(date + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return 'Nie określono';
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = d.getUTCFullYear(),
    start = new Date(Date.UTC(y, 0, 1));
  return `${y}-W${String(Math.ceil(((d - start) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}
export function detailedSummaries(state, entries) {
  const dims = [
    ['Wg zleceń', (e) => state.orders.find((o) => o.id === e.orderId)?.name || 'Nieznane'],
    ['Wg pracowników', (e) => e.employee || 'Nie określono'],
    ['Wg papieru', (e) => e.paper || 'Nie określono'],
    ['Wg maszyn', (e) => e.machine || 'Nie określono'],
    ['Tygodnie', (e) => isoWeek(e.date)],
    ['Miesiące', (e) => (e.date ? e.date.slice(0, 7) : 'Nie określono')],
    [
      'Kwartały',
      (e) =>
        e.date
          ? `${e.date.slice(0, 4)}-Q${Math.floor((Number(e.date.slice(5, 7)) - 1) / 3) + 1}`
          : 'Nie określono',
    ],
  ];
  const headers = [
    'Grupa',
    'Dni',
    'Zmiany',
    'Wpisy',
    'Wykonano [szt.]',
    'Odpad [szt.]',
    'Odpad [%]',
    'Odpad [m]',
    'Bobiny zakończone',
  ];
  return dims.map(([title, key]) => {
    const map = new Map();
    for (const e of entries) {
      const k = key(e),
        g = map.get(k) || {
          days: new Set(),
          shifts: new Set(),
          entries: 0,
          p: 0,
          w: 0,
          wm: 0,
          done: 0,
        };
      g.days.add(e.date);
      g.shifts.add(`${e.date}|${e.shift}`);
      g.entries++;
      g.p += Number(e.produced) || 0;
      g.w += Number(e.waste) || 0;
      g.wm += Number(e.wasteM) || 0;
      g.done += e.done === 'TAK' ? 1 : 0;
      map.set(k, g);
    }
    return {
      title,
      headers,
      rows: [...map]
        .sort(([a], [b]) => a.localeCompare(b, 'pl'))
        .map(([name, g]) => [
          name,
          g.days.size,
          g.shifts.size,
          g.entries,
          g.p,
          g.w,
          g.p + g.w ? Number(((g.w / (g.p + g.w)) * 100).toFixed(2)) : 0,
          g.wm,
          g.done,
        ]),
    };
  });
}
export function orderProgress(state, entries, selectedCorrections, orderId = '') {
  return state.orders
    .filter((o) => !orderId || o.id === orderId)
    .map((o) => {
      const sum = (rows, field) =>
        rows.filter((r) => r.orderId === o.id).reduce((n, r) => n + (Number(r[field]) || 0), 0);
      const periodEntries = sum(entries, 'produced'),
        periodCorrection = sum(selectedCorrections, 'delta');
      const total = sum(state.entries, 'produced') + sum(state.corrections || [], 'delta');
      const target = Number(o.target) || 0,
        left = Math.max(0, target - total),
        last = [...state.entries].reverse().find((e) => e.orderId === o.id);
      const cap = Number(o.capacity) || Number(last?.capacity) || 0,
        len = Number(o.length) || Number(last?.length) || 0,
        waste = Math.min(Math.max(Number(state.stockWastePct ?? 1), 0), 99.9) / 100;
      const expected = len > 0 ? Math.floor(cap / len) * (1 - waste) : 0,
        forecast = expected > 0 ? Math.ceil(left / expected) : '—';
      const periodWaste = sum(entries, 'waste'),
        periodWastePct =
          periodEntries + periodWaste
            ? Number(((periodWaste / (periodEntries + periodWaste)) * 100).toFixed(2))
            : 0;
      return [
        o.name,
        target,
        periodEntries,
        periodCorrection,
        periodEntries + periodCorrection,
        total,
        target ? Number(Math.min(100, (total / target) * 100).toFixed(2)) : 0,
        left,
        o.closed ? 'zamknięte' : 'otwarte',
        periodWaste,
        periodWastePct,
        forecast,
      ];
    });
}
export function reportMetrics(state, entries) {
  const grouped = new Map();
  for (const e of entries) {
    const key = JSON.stringify([e.date, String(e.shift), e.machine]),
      g = grouped.get(key) || { produced: 0 };
    g.produced += Number(e.produced) || 0;
    grouped.set(key, g);
  }
  let production = 0,
    effective = 0,
    equivalent = 0,
    skipped = 0;
  for (const g of shiftGroups(state)) {
    const part = grouped.get(g.key);
    if (!part) continue;
    if (g.flag) {
      skipped++;
      continue;
    }
    const share = g.produced ? part.produced / g.produced : 1;
    production += part.produced;
    effective += g.effective * share;
    equivalent += (g.effective * share) / g.bounds.duration;
  }
  const produced = entries.reduce((n, e) => n + (Number(e.produced) || 0), 0),
    waste = entries.reduce((n, e) => n + (Number(e.waste) || 0), 0);
  return [
    ['Dni produkcji', new Set(entries.map((e) => e.date)).size],
    ['Zmiany', new Set(entries.map((e) => `${e.date}|${e.shift}`)).size],
    ['Wpisy', entries.length],
    ['Wykonano [szt.]', produced],
    ['Odpad [szt.]', waste],
    ['Odpad [%]', produced + waste ? Number(((waste / (produced + waste)) * 100).toFixed(2)) : 0],
    ['Wydajność [szt./h]', effective ? Number((production / effective).toFixed(2)) : '—'],
    ['Śr. / pełną zmianę', equivalent ? Number((production / equivalent).toFixed(2)) : '—'],
    ['Pominięte zmiany do sprawdzenia', skipped],
    ['Bobiny zakończone', entries.filter((e) => e.done === 'TAK').length],
  ];
}
