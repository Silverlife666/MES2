import { onlineBobbinId } from './bobina-stock.js?v=firmowe-20261223-18';

// Identyfikator bobiny obejmuje zlecenie i materiał. Numer sam w sobie się powtarza.
export function historyStatuses(entries) {
  const groups = new Map(),
    result = new Map();
  const compare = (a, b) =>
    String(a.day || '').localeCompare(String(b.day || '')) ||
    (Number(a.shift) || 0) - (Number(b.shift) || 0) ||
    String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
    Number(!!a.done) - Number(!!b.done) ||
    String(a.id).localeCompare(String(b.id));
  for (const e of entries) {
    const key = onlineBobbinId({
      orderId: e.order_id,
      bobbin: e.bobbin,
      capacity: e.capacity,
      length: e.roll_length,
      paper: e.paper,
    });
    if (!key) {
      result.set(e.id, e.done ? 'complete' : 'open');
      continue;
    }
    const group = groups.get(key) || [];
    group.push(e);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    group.sort(compare);
    for (let i = 0; i < group.length; i++) {
      const e = group[i];
      result.set(e.id, e.done ? 'complete' : i < group.length - 1 ? 'resumed' : 'open');
    }
  }
  return result;
}
