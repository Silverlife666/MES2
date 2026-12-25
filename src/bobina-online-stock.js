const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
// Oddziel pozycje testowe przypisane wyłącznie do usuniętych zleceń.
// Stan pozostaje w bazie i nie jest częścią aktywnego widoku.
export function partitionTestStock(stock, orders, entries) {
  const groups = new Map();
  for (const s of stock) {
    const k = JSON.stringify([s.paper, Number(s.capacity)]);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  const active = [],
    archived = [];
  for (const items of groups.values()) {
    const paper = items[0].paper,
      capacity = Number(items[0].capacity);
    const related = orders.filter((o) => o.paper === paper && Number(o.capacity) === capacity);
    const hasEntry = entries.some((e) => e.paper === paper && Number(e.capacity) === capacity);
    const explicitTest =
      /^test$/i.test(String(paper).trim()) &&
      !hasEntry &&
      related.every((o) => o.deleted_at || o.closed);
    const test =
      explicitTest ||
      (/^P-[0-9a-f]{6,}$/i.test(paper) &&
        related.length > 0 &&
        related.every((o) => o.deleted_at) &&
        !hasEntry &&
        items.every((s) => s.created_by && related.some((o) => o.created_by === s.created_by)));
    (test ? archived : active).push(...items);
  }
  return { active, archived };
}
export function mountOnlineStock(
  root,
  { warehouse, config = {}, paperField, can, client, refresh },
) {
  const write = can('bobina.stock'),
    configure = can('bobina.config');
  root.innerHTML = `<section class="panel"><h2>Magazyn bobin</h2>
 <p class="panel-note">Potrzeba uwzględnia materiał zlecenia lub ostatni wpis, otwarte resztki i planowany odpad (maksymalnie 95%). Nie obejmuje zleceń bez kompletnych danych materiałowych${warehouse.incomplete.length ? ': ' + esc(warehouse.incomplete.join(', ')) : '.'}</p>
 ${configure ? `<form id="stock-waste-plan" class="demo-form"><label>Planowany odpad [%]<input name="waste" type="number" min="0" max="95" step="0.1" value="${esc(config.stockWastePct ?? 1)}" required></label><button class="button">Zapisz plan</button></form>` : ''}
 ${write ? `<form id="stock-online-form" class="demo-form"><label>Typ papieru${paperField({ required: true })}</label><label>Pojemność bobiny [m]<input name="capacity" type="number" min="0.01" step="any" required></label><label>Ilość [szt.]<input name="quantity" type="number" min="0" step="1" required></label><label>Operacja<select name="operation"><option value="count">Ustaw policzony stan</option><option value="delivery">Dodaj dostawę</option></select></label><button class="button">Zapisz stan</button></form>` : ''}
 <p id="stock-online-status" role="status"></p>
 <div class="table-wrap"><table><thead><tr><th>Papier</th><th>Bobina [m]</th><th>Stan [szt.]</th><th>Potrzeba [szt.]</th><th>Bilans</th></tr></thead><tbody>
 ${warehouse.rows.map((x) => `<tr><td>${esc(x.paper)}</td><td>${esc(x.capacity)}</td><td>${x.current === null ? 'Niepoliczony' : esc(x.current)}</td><td>${esc(x.need || 0)}</td><td>${x.current === null ? 'Brak danych' : esc(x.current - (x.need || 0))}</td></tr>`).join('') || '<tr><td colspan="5">Brak danych magazynowych.</td></tr>'}</tbody></table></div>
 </section>`;
  const status = root.querySelector('#stock-online-status');
  const run = async (resource, body) => {
    try {
      await client.request(resource, { method: 'POST', body });
      await refresh('Zapisano magazyn Bobin.');
    } catch (e) {
      status.textContent = e.message;
    }
  };
  root.querySelector('#stock-waste-plan')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = Number(new FormData(e.currentTarget).get('waste'));
    if (n >= 0 && n <= 95)
      run('rpc/mes2_save_bobina_config', { p_config: { ...config, stockWastePct: n } });
  });
  root.querySelector('#stock-online-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      paper = String(f.get('paper')).trim(),
      capacity = Number(f.get('capacity')),
      quantity = Number(f.get('quantity')),
      operation = f.get('operation');
    if (
      !paper ||
      !(capacity > 0) ||
      !Number.isSafeInteger(quantity) ||
      quantity < 0 ||
      (operation === 'delivery' && quantity === 0)
    ) {
      status.textContent = 'Sprawdź dane magazynu.';
      return;
    }
    run('rpc/mes2_save_stock', {
      p_paper: paper,
      p_capacity: capacity,
      p_quantity: quantity,
      p_operation: operation,
    });
  });
}
