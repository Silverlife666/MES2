export const core = 130;
export const defaults = [
  ['Różowy 14 gsm', 365, 5000],
  ['Biały 14 gsm', 365, 5000],
  ['Biały 12,5 gsm', 280, 3000],
  ['Organic 13,5 gsm', 295, 5000],
  ['Niebieski 14 gsm', 359, 5000],
  ['Brązowy 14 gsm', 362, 5000],
];
export function thickness(d, m) {
  if (!(d > core && m > 0)) throw Error('Nieprawidłowa kalibracja');
  return (Math.PI * (d * d - core * core)) / 4 / (m * 1000);
}
export function meters(d, t) {
  if (!(d > core && t > 0)) throw Error('Nieprawidłowa średnica lub kalibracja');
  return (Math.PI * (d * d - core * core)) / 4 / t / 1000;
}
export function initialCalibrations() {
  return Object.fromEntries(
    defaults.map(([p, d, m]) => [
      p,
      { thickness: thickness(d, m), reference: 'Ø' + d + ' mm = ' + m + ' m' },
    ]),
  );
}
export function emptyData() {
  return {
    records: [],
    stock: [],
    orders: [],
    archive: [],
    assignments: {},
    relations: [],
    conversions: [],
    planned: {},
    corrections: {},
    fulfillments: {},
  };
}
export function itemKey(r) {
  return [r.position, r.name, r.type]
    .map((v) =>
      String(v || '')
        .trim()
        .toLocaleLowerCase('pl'),
    )
    .join('|');
}
export function summarize(data) {
  const map = new Map();
  for (const [field, rows] of [
    ['stock', data.stock || []],
    ['order', data.orders || []],
  ])
    for (const r of rows) {
      const key = itemKey(r);
      if (key === '||') continue;
      if (!map.has(key))
        map.set(key, { position: r.position, name: r.name, type: r.type, stock: 0, order: 0, key });
      map.get(key)[field] += Math.max(0, Number(r.quantity) || 0);
    }
  const consumed = {},
    produced = {},
    coverage = {},
    plannedCoverage = {},
    fulfillment = {};
  const count = (v) => Math.max(0, Math.trunc(Number(v) || 0));
  for (const c of data.conversions || []) {
    const semi = map.get(c.semi_key),
      finished = map.get(c.finished_key);
    if (!semi || !finished) continue;
    const used = Math.min(count(c.consume), Math.max(0, semi.stock - (consumed[c.semi_key] || 0)));
    consumed[c.semi_key] = (consumed[c.semi_key] || 0) + used;
    produced[c.finished_key] = (produced[c.finished_key] || 0) + Math.max(0, used - count(c.waste));
  }
  for (const r of data.relations || []) {
    const semi = map.get(r.semi_key),
      finished = map.get(r.finished_key);
    if (!semi || !finished) continue;
    const factor = Math.max(Number(r.factor) || 1, 0.0001);
    coverage[r.semi_key] = Math.min(
      Math.max(0, semi.order - semi.stock),
      Math.floor(finished.stock * factor),
    );
    plannedCoverage[r.semi_key] = Math.floor(count(data.planned?.[r.finished_key]) * factor);
    fulfillment[r.semi_key] = r.fulfillment || 'Zlecić półprodukt';
  }
  return [...map.values()]
    .map((r) => {
      const covered = coverage[r.key] || 0,
        used = consumed[r.key] || 0,
        made = produced[r.key] || 0,
        planned = count(data.planned?.[r.key]),
        correction = Math.trunc(Number(data.corrections?.[r.key]) || 0);
      const forecast = Math.max(0, r.stock - used + made + planned + correction),
        forecastDifference = forecast + covered + (plannedCoverage[r.key] || 0) - r.order;
      return {
        ...r,
        covered,
        used,
        made,
        planned,
        correction,
        forecast,
        forecastDifference,
        afterPlan: Math.max(0, -forecastDifference),
        toOrder: Math.max(0, r.order - r.stock - covered),
        difference: r.stock - r.order,
        executor: data.assignments?.[r.key] || '',
        fulfillment: data.fulfillments?.[r.key] || fulfillment[r.key] || 'Decyzja ręczna',
      };
    })
    .sort((a, b) =>
      String(a.position || '').localeCompare(String(b.position || ''), 'pl', { numeric: true }),
    );
}
export function importWorkspace(module, x, makeId) {
  const normalize = (rows) => (rows || []).map((r) => ({ ...r, id: r.id || makeId() }));
  if (module === 'calc-swm' && x?.calibrations && Array.isArray(x.records)) {
    for (const c of Object.values(x.calibrations))
      if (!Number.isFinite(c.thickness) || c.thickness <= 0)
        throw Error('Nieprawidłowa kalibracja.');
    return { ...emptyData(), calibrations: x.calibrations, records: normalize(x.records) };
  }
  if (module === 'zapotrzebowanie') {
    if (Array.isArray(x?.stock) && Array.isArray(x.order)) {
      return {
        ...emptyData(),
        stock: normalize(x.stock),
        orders: normalize(x.order),
        assignments: x.executors || {},
        archive: (x.archive || []).map((a) => ({
          id: a.id || makeId(),
          title: a.title || a.name || 'Zestawienie',
          createdAt: a.createdAt,
          stock: normalize(a.data?.stock),
          orders: normalize(a.data?.order),
          assignments: a.data?.executors || {},
        })),
      };
    }
  }
  if (x && ['stock', 'orders', 'records', 'archive'].every((k) => Array.isArray(x[k])))
    return {
      ...x,
      ...Object.fromEntries(
        ['stock', 'orders', 'records', 'archive'].map((k) => [k, normalize(x[k])]),
      ),
    };
  throw Error('Nieobsługiwany format JSON.');
}
export function importOrderArchive(current, entries, makeId) {
  const result = JSON.parse(JSON.stringify(current));
  const seen = new Set(result.archive.map((a) => String(a.title) + '|' + String(a.createdAt)));
  for (const a of entries) {
    const title = a.title || a.name || 'Zestawienie',
      key = title + '|' + String(a.createdAt);
    if (seen.has(key)) continue;
    seen.add(key);
    const d = a.data || a;
    const normalize = (rows) => (rows || []).map((r) => ({ ...r, id: r.id || makeId() }));
    result.archive.push({
      id: a.id || makeId(),
      title,
      createdAt: a.createdAt,
      stock: normalize(d.stock),
      orders: normalize(d.order || d.orders),
      assignments: d.executors || d.assignments || {},
    });
  }
  return result;
}
