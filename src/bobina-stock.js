import { totalForOrder } from './bobina-reports.js?v=mes2-40';
// Wyłącznie lokalny prototyp; nie łączy się z magazynem produkcyjnym.
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const keyOf = (e) =>
  String(e.bobbin || '')
    .trim()
    .toLocaleLowerCase('pl');

// Old Bobina assigns a bobbin identity within an order and material run.
// A human bobbin label alone is not globally unique across orders.
export const onlineBobbinId = (e) =>
  e.bobbin
    ? JSON.stringify([
        e.orderId || '',
        String(e.bobbin).trim().toLocaleLowerCase('pl'),
        Number(e.capacity) || 0,
        Number(e.length) || 0,
        e.paper || '',
      ])
    : '';

// Import zapisuje wiele wpisów z jednakowym czasem utworzenia.
// Dzień produkcji i zakończenie rozstrzygają kolejność wpisów tej samej bobiny.
export function onlineRemnants(entries) {
  const latest = new Map();
  const newer = (a, b) => {
    const dayA = String(a.date || ''),
      dayB = String(b.date || '');
    if (dayA !== dayB) return dayA > dayB;
    if (a.done !== b.done) return a.done === 'TAK';
    const timeA = String(a.createdAt ?? a.created ?? ''),
      timeB = String(b.createdAt ?? b.created ?? '');
    return timeA > timeB || (timeA === timeB && String(a.id) > String(b.id));
  };
  for (const e of entries) {
    const key = onlineBobbinId(e);
    if (!key) continue;
    const prior = latest.get(key);
    if (!prior || newer(e, prior)) latest.set(key, e);
  }
  return [...latest.values()].filter((e) => e.done !== 'TAK' && e.remaining > 0);
}
export function remnants(entries) {
  const latest = new Map();
  entries.forEach((e, index) => {
    const key = keyOf(e);
    if (!key) return;
    const prior = latest.get(key);
    if (
      !prior ||
      String(e.date) > String(prior.e.date) ||
      (e.date === prior.e.date && index > prior.index)
    )
      latest.set(key, { e, index });
  });
  return [...latest.values()]
    .map((x) => x.e)
    .filter((e) => e.done !== 'TAK' && Number(e.remaining) > 0);
}

export function mountStock(root, getState, commit, rerender, allowed, allowedConfig) {
  const state = getState(),
    stock = Array.isArray(state.stock) ? state.stock : [],
    entries = state.entries;
  const rem = remnants(entries);
  const first = new Map();
  entries.forEach((e) => {
    const k = keyOf(e);
    if (k && Number.isFinite(e.created) && (!first.has(k) || e.created < first.get(k).created))
      first.set(k, e);
  });
  const current = (item) =>
    item.quantity -
    [...first.entries()].filter(
      ([key, e]) =>
        (Array.isArray(item.knownBobbins)
          ? !item.knownBobbins.includes(key)
          : e.created > item.countedAt) &&
        e.paper === item.paper &&
        Number(e.capacity) === item.capacity,
    ).length;
  const groups = new Map();
  const waste = Math.min(Math.max(Number(state.stockWastePct ?? 1) / 100, 0), 0.95);
  const incomplete = [];
  for (const order of state.orders) {
    if (order.closed) continue;
    const es = entries.filter((e) => e.orderId === order.id),
      last = [...es]
        .reverse()
        .find((e) => e.paper && Number(e.capacity) > 0 && Number(e.length) > 0);
    const remaining = Math.max(0, Number(order.target) - totalForOrder(state, order.id));
    if (!remaining) continue;
    const paper = order.paper || last?.paper,
      capacity = Number(order.capacity) || Number(last?.capacity),
      length = Number(order.length) || Number(last?.length);
    if (!paper || !(capacity > 0) || !(length > 0)) {
      incomplete.push(order.name);
      continue;
    }
    const k = JSON.stringify([paper, capacity]),
      g = groups.get(k) || { paper, capacity, metres: 0 };
    g.metres += (remaining * length) / (1 - waste);
    groups.set(k, g);
  }
  for (const r of rem) {
    let available = Number(r.remaining);
    [...groups.values()]
      .filter((g) => g.paper === r.paper)
      .sort((a, b) => b.metres - a.metres)
      .forEach((g) => {
        const used = Math.min(available, g.metres);
        g.metres -= used;
        available -= used;
      });
  }
  const rows = new Map(
    stock.map((s) => [JSON.stringify([s.paper, s.capacity]), { ...s, quantity: current(s) }]),
  );
  for (const [k, g] of groups)
    rows.set(k, {
      ...(rows.get(k) || { paper: g.paper, capacity: g.capacity, quantity: null }),
      need: Math.ceil(g.metres / g.capacity - 1e-9),
    });
  root.innerHTML = `<section class="panel"><h2>Resztki bobin — test</h2><p class="panel-note">Ostatni wpis dla numeru bobiny określa jej stan. Suma: ${rem.reduce((n, e) => n + Number(e.remaining), 0)} m. Numer bobiny musi być unikalny.</p><div class="table-wrap"><table><thead><tr><th>Bobina</th><th>Papier</th><th>Zlecenie</th><th>Data</th><th>Reszta [m]</th><th>Możliwe rolki</th><th></th></tr></thead><tbody>${rem.map((e) => `<tr><td>${esc(e.bobbin)}</td><td>${esc(e.paper || '—')}</td><td>${esc(state.orders.find((o) => o.id === e.orderId)?.name || '—')}</td><td>${esc(e.date)}</td><td>${esc(e.remaining)}</td><td>${e.length > 0 ? Math.floor(e.remaining / e.length) : '—'}</td><td><button type="button" data-writeoff="${esc(e.id)}">Spisz</button></td></tr>`).join('') || '<tr><td colspan="7">Brak otwartych bobin z resztką.</td></tr>'}</tbody></table></div></section>
  <section class="panel"><h2>Magazyn bobin — test</h2><p class="panel-note">Potrzeba uwzględnia materiał zlecenia lub ostatni wpis, otwarte resztki i planowany odpad (maksymalnie 95%). Nie obejmuje zleceń bez kompletnych danych materiałowych${incomplete.length ? ': ' + esc(incomplete.join(', ')) : '.'}</p><form id="waste-plan-form" class="demo-form"><label>Planowany odpad [%]<input name="waste" type="number" min="0" max="95" step="0.1" value="${esc(state.stockWastePct ?? 1)}" required></label><button>Zapisz plan</button></form><form id="stock-form" class="demo-form"><label>Typ papieru<input name="paper" required maxlength="100"></label><label>Pojemność bobiny [m]<input name="capacity" type="number" min="0.01" step="any" required></label><label>Ilość [szt.]<input name="quantity" type="number" min="0" step="1" required></label><label>Operacja<select name="operation"><option value="count">Ustaw policzony stan</option><option value="delivery">Dodaj dostawę</option></select></label><button class="button">Zapisz w teście</button></form><p id="stock-status" role="status"></p><div class="table-wrap"><table><thead><tr><th>Papier</th><th>Bobina [m]</th><th>Stan [szt.]</th><th>Potrzeba [szt.]</th><th>Bilans</th></tr></thead><tbody>${[...rows.values()].map((x) => `<tr><td>${esc(x.paper)}</td><td>${x.capacity}</td><td>${x.quantity === null ? 'Niepoliczony' : x.quantity}</td><td>${x.need ?? 0}</td><td>${x.quantity === null ? 'Brak danych' : x.quantity - (x.need || 0)}</td></tr>`).join('') || '<tr><td colspan="5">Brak danych magazynowych.</td></tr>'}</tbody></table></div></section>`;
  if (!allowedConfig()) root.querySelector('#waste-plan-form').hidden = true;
  root.querySelector('#waste-plan-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!allowedConfig()) return;
    const n = Number(new FormData(e.currentTarget).get('waste'));
    if (!Number.isFinite(n) || n < 0 || n > 95) return;
    if (commit({ ...getState(), stockWastePct: n })) rerender('Zapisano planowany odpad.');
  });
  root.querySelector('#stock-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!allowed()) return;
    const f = new FormData(event.currentTarget),
      paper = String(f.get('paper')).trim(),
      capacity = Number(f.get('capacity')),
      quantity = Number(f.get('quantity')),
      old = stock.find((s) => s.paper === paper && s.capacity === capacity);
    if (
      !paper ||
      !Number.isFinite(capacity) ||
      capacity <= 0 ||
      !Number.isSafeInteger(quantity) ||
      quantity < 0 ||
      (f.get('operation') === 'delivery' && (!old || quantity === 0))
    ) {
      root.querySelector('#stock-status').textContent =
        'Podaj poprawne dane. Dostawa wymaga wcześniej policzonego stanu i dodatniej ilości.';
      return;
    }
    const value = f.get('operation') === 'delivery' ? current(old) + quantity : quantity;
    if (
      commit({
        ...getState(),
        stock: [
          ...stock.filter((s) => s !== old),
          {
            paper,
            capacity,
            quantity: value,
            countedAt: Date.now(),
            knownBobbins: [...first.keys()],
          },
        ],
      })
    )
      rerender('Zapisano stan testowy.');
  });
  root.querySelectorAll('[data-writeoff]').forEach((button) =>
    button.addEventListener('click', () => {
      if (!allowed()) return;
      const e = remnants(getState().entries).find((x) => x.id === button.dataset.writeoff);
      if (!e || !(e.length > 0)) {
        root.querySelector('#stock-status').textContent =
          'Do spisania potrzebna jest dodatnia długość rolki.';
        return;
      }
      if (!confirm(`Spisać ${e.remaining} m resztki bobiny ${e.bobbin} jako odpad w teście?`))
        return;
      const n = Math.floor(e.remaining / e.length),
        now = new Date(),
        localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10);
      if (e.date > localDate) {
        root.querySelector('#stock-status').textContent =
          'Nie można spisać bobiny z wpisem datowanym w przyszłości.';
        return;
      }
      const item = {
        ...e,
        id: crypto.randomUUID(),
        date: localDate,
        created: Date.now(),
        produced: 0,
        waste: n,
        wasteM: n * e.length,
        remaining: 0,
        done: 'TAK',
        downMinutes: 0,
        downReason: '',
        reason: 'Spisanie resztki',
        notes: 'Spisanie resztki bobiny',
      };
      if (commit({ ...getState(), entries: [...getState().entries, item] }))
        rerender('Spisano testową resztkę.');
    }),
  );
}
