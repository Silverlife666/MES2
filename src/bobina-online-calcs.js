import { totalForOrder } from './bobina-reports.js';
import { onlineRemnants, onlineBobbinId } from './bobina-stock.js?v=firmowe-20261223-18';
export function onlineState(orders, entries, shifts, corrections) {
  return {
    orders: orders.map((o) => ({
      id: o.id,
      name: o.name,
      target: o.target,
      paper: o.paper,
      capacity: Number(o.capacity) || 0,
      length: Number(o.roll_length) || 0,
      closed: o.closed,
      deleted: !!o.deleted_at,
    })),
    entries: entries.map((e) => ({
      id: e.id,
      orderId: e.order_id,
      date: e.day,
      created: Date.parse(e.created_at),
      createdAt: String(e.created_at || ''),
      employee: e.employee_id,
      machine: e.machine,
      shift: String(e.shift),
      produced: e.produced,
      waste: e.waste || 0,
      wasteM: (Number(e.waste) || 0) * (Number(e.roll_length) || 0),
      reason: e.waste_reason || '',
      paper: e.paper,
      bobbin: e.bobbin,
      capacity: Number(e.capacity) || 0,
      length: Number(e.roll_length) || 0,
      remaining: Number(e.remaining) || 0,
      done: e.done ? 'TAK' : 'NIE',
      downMinutes: e.downtime_minutes || 0,
      downReason: e.down_reason || '',
      notes: e.notes || '',
    })),
    corrections: corrections.map((c) => ({
      id: c.id,
      orderId: c.order_id,
      delta: c.delta,
      reason: c.reason,
      date: String(c.created_at).slice(0, 10),
    })),
    shifts: [
      ...new Map(
        [...shifts]
          .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))
          .map((s) => [
            JSON.stringify([s.day, String(s.shift), s.machine]),
            { key: JSON.stringify([s.day, String(s.shift), s.machine]), hours: Number(s.hours) },
          ]),
      ).values(),
    ],
    stockWastePct: 1,
  };
}
export function onlineStock(state, stock) {
  const first = new Map(),
    latest = new Map(),
    needed = new Map(),
    incomplete = [];
  for (const e of state.entries) {
    const k = onlineBobbinId(e),
      prior = first.get(k);
    if (
      k &&
      (!prior || String(e.createdAt ?? e.created) < String(prior.createdAt ?? prior.created))
    )
      first.set(k, e);
  }
  for (const s of stock) {
    const k = JSON.stringify([s.paper, Number(s.capacity)]),
      prior = latest.get(k);
    if (
      !prior ||
      String(s.created_at) > String(prior.created_at) ||
      (s.created_at === prior.created_at && s.id > prior.id)
    )
      latest.set(k, s);
  }
  for (const o of state.orders) {
    if (o.closed || o.deleted) continue;
    const left = Math.max(0, Number(o.target) - totalForOrder(state, o.id));
    if (!left) continue;
    const last = [...state.entries]
        .reverse()
        .find((e) => e.orderId === o.id && e.paper && e.capacity > 0 && e.length > 0),
      paper = o.paper || last?.paper,
      capacity = o.capacity || last?.capacity,
      length = o.length || last?.length;
    if (!paper || !capacity || !length) {
      incomplete.push(o.name);
      continue;
    }
    const k = JSON.stringify([paper, capacity]),
      n = needed.get(k) || { paper, capacity, metres: 0 };
    n.metres +=
      (left * length) / (1 - Math.min(Math.max(Number(state.stockWastePct ?? 1), 0), 95) / 100);
    needed.set(k, n);
  }
  for (const r of onlineRemnants(state.entries)) {
    let available = r.remaining;
    for (const g of [...needed.values()]
      .filter((g) => g.paper === r.paper)
      .sort((a, b) => b.metres - a.metres)) {
      const taken = Math.min(available, g.metres);
      g.metres -= taken;
      available -= taken;
    }
  }
  const rows = new Map();
  for (const [k, s] of latest) {
    const used = [...first.values()].filter(
      (e) =>
        e.paper === s.paper &&
        e.capacity === Number(s.capacity) &&
        String(e.createdAt ?? e.created) > String(s.created_at),
    ).length;
    rows.set(k, {
      paper: s.paper,
      capacity: Number(s.capacity),
      current: s.quantity - used,
      need: 0,
    });
  }
  for (const [k, n] of needed) {
    const row = rows.get(k) || { paper: n.paper, capacity: n.capacity, current: null };
    row.need = Math.ceil(n.metres / n.capacity - 1e-9);
    rows.set(k, row);
  }
  return { rows: [...rows.values()], incomplete };
}

export function detectOpenBobbins(entries, { orderId = '', machine = '' } = {}) {
  return onlineRemnants(entries)
    .filter((e) => (!orderId || e.orderId === orderId) && (!machine || e.machine === machine))
    .sort(
      (a, b) =>
        String(a.date || '').localeCompare(String(b.date || '')) ||
        String(a.bobbin).localeCompare(String(b.bobbin), 'pl'),
    );
}
