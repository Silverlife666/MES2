import { sharedSession } from './shared-session.js?v=mes2-56';
import { onlineStock } from './bobina-online-calcs.js?v=mes2-56';
const KEYS = {
  bobina: 'emburn-mes-2-demo-bobina-v1',
  pakowanie: 'emburn-mes-2-demo-pakowanie-v1',
  klejenie: 'emburn-mes-2-demo-klejenie-v1',
  inventory: 'emburn-mes-2-demo-hala-inventory-v1',
};
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const qty = (value) => Math.round(Number(value) || 0).toLocaleString('pl-PL');
const fmtPct = (value) =>
  `${(Number(value) || 0).toLocaleString('pl-PL', { maximumFractionDigits: 1 })}%`;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const shiftDate = (date, days) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const read = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
};

export function mountHala(container) {
  let showClosed = false,
    inventoryMode = false,
    orderFilter = 'all',
    lastRefreshAt = null;
  let inv = {},
    data = null,
    loading = false,
    saving = false,
    error = '';
  const style = `<style>
    .hall{color:#172b45}.hall *{box-sizing:border-box}.hall-head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin:8px 0 16px}.hall-head h1{margin:0}.hall-head p{margin:5px 0;color:#62738b}.hall-badge{white-space:nowrap;background:#e8f5ee;color:#176343;border-radius:20px;padding:8px 13px;font-size:13px;font-weight:700}.hall-notice{margin:12px 0 16px;padding:11px 14px;border:1px solid #edcf7b;border-radius:9px;background:#fff7df;color:#6b4e00;font-size:13px}.hall-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:12px 0 18px}.hall-kpi{background:#fff;border:1px solid #d5e0ed;border-radius:10px;padding:15px 17px}.hall-kpi b{display:block;font-size:clamp(23px,2.2vw,34px);line-height:1.15;color:#163f70}.hall-kpi span{display:block;margin-top:5px;color:#62738b;font-size:13px}.hall-kpi.roll b{color:#2c6db7}.hall-kpi.pack b{color:#bd7914}.hall-kpi.glue b{color:#16845d}.hall-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 12px;color:#667891;font-size:13px}.hall-toolbar button,.hall-invbar button{font:inherit;font-weight:700;border:1px solid #c9d8e9;border-radius:7px;background:#fff;color:#194775;padding:8px 12px;cursor:pointer}.hall-toolbar button[aria-pressed=true]{background:#194775;color:#fff}.hall-filter-label{display:inline-flex;align-items:center;gap:6px;margin-right:8px;font-size:12px;font-weight:700}.hall-filter-label select{font:inherit;border:1px solid #c9d8e9;border-radius:7px;background:#fff;color:#194775;padding:8px;max-width:210px}.hall-panel{background:#fff;border:1px solid #d5e0ed;border-radius:11px;padding:16px;margin:12px 0}.hall-panel h2{margin:0 0 4px;color:#173f70;font-size:18px}.hall-panel>p{margin:4px 0 12px;color:#62738b;font-size:13px}.hall-table-wrap{overflow:auto}.hall-table{border-collapse:collapse;width:100%;min-width:1040px;font-size:13px}.hall-table th{background:#173f70;color:#fff;text-align:left;padding:9px 10px;white-space:nowrap}.hall-table td{border-bottom:1px solid #e1e8f0;padding:9px 10px;vertical-align:middle}.hall-compact-table{min-width:0}.hall-table tr.closed{opacity:.55}.hall-order{font-weight:700;color:#173f70}.hall-order small{display:block;color:#718198;font-weight:400;margin-top:3px}.hall-progress{min-width:110px}.hall-progress b{font-size:12px;font-weight:600}.hall-progress span{display:block;height:8px;background:#e8eef5;border-radius:9px;overflow:hidden;margin-top:5px}.hall-progress i{height:100%;display:block;border-radius:9px;background:#3981ce}.hall-progress.pack i{background:#d7962c}.hall-progress.glue i{background:#19845c}.hall-wip{font-weight:700;text-align:center;color:#2c6db7}.hall-wip.w2{color:#bd7914}.hall-wip.neg{color:#b82e38}.hall-tag{display:inline-block;margin-top:4px;padding:3px 6px;border-radius:5px;background:#fff0ed;color:#a52e28;font-size:11px}.hall-activity,.hall-waste{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.hall-stage{border:1px solid #dbe4ef;border-radius:9px;padding:13px}.hall-stage h3{margin:0 0 10px;font-size:14px;color:#173f70}.hall-stage.roll h3{color:#2c6db7}.hall-stage.pack h3{color:#bd7914}.hall-stage.glue h3{color:#16845d}.hall-stage dl{margin:0}.hall-stage dl div{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid #eef2f6;font-size:13px}.hall-stage dl div:last-child{border-bottom:0}.hall-stage dt{color:#62738b}.hall-stage dd{margin:0;font-weight:700}.hall-stage .hall-today{font-size:20px;color:#173f70}.hall-reasons{margin:0;padding:0;list-style:none}.hall-reasons li{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #edf1f6;font-size:13px}.hall-reasons li:last-child{border-bottom:0}.hall-invbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 12px;margin:10px 0;background:#edf4fb;border:1px solid #d0deec;border-radius:8px;color:#344d69;font-size:13px}.hall-inv-input{width:100px;padding:6px;border:1px solid #c6d6e8;border-radius:6px;color:#172b45}.hall-small{color:#62738b;font-size:12px}.hall-empty{padding:18px;text-align:center;color:#718198}.hall-stock-status.ok{color:#197245;font-weight:700}.hall-stock-status.bad{color:#b42b36;font-weight:700}.hall-foot{color:#738198;font-size:12px;margin-top:10px}
    @media(max-width:900px){.hall-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.hall-activity,.hall-waste{grid-template-columns:1fr}.hall-head{display:block}.hall-badge{display:inline-block;margin-top:8px}}
    @media(max-width:520px){.hall-kpis{gap:8px}.hall-kpi{padding:12px}.hall-kpi span{font-size:12px}.hall-panel{padding:12px}.hall-toolbar{align-items:flex-start}.hall-invbar{align-items:flex-start}}
  </style>`;

  async function load() {
    if (loading || saving) return;
    loading = true;
    try {
      const snap = await sharedSession.client.request('rpc/mes2_hall_snapshot', {
        method: 'POST',
        body: {},
      });
      const orders = (snap.orders || []).map((o) => ({
        ...o,
        wip1: Number(o.roll) - Number(o.packed) - Number(o.shortage),
        wip2: Number(o.packed) - Number(o.glued),
        corrections: [],
      }));
      data = {
        orders,
        bEntries: snap.bobina || [],
        pEntries: snap.packing || [],
        gEntries: snap.glue || [],
        stock: snap.stock || [],
        stockWastePct: Number(snap.stockWastePct) || 0,
      };
      inv = Object.fromEntries((snap.inventory || []).map((i) => [i.orderId + '|' + i.stage, i]));
      error = '';
      lastRefreshAt = new Date();
    } catch (e) {
      error = e.message || 'Nie udało się pobrać danych Hali.';
    } finally {
      loading = false;
      if (container.isConnected) render();
    }
  }
  const progress = (value, target, type) => {
    const pct = target > 0 ? Math.max(0, Math.min(100, (value / target) * 100)) : 0;
    return `<div class="hall-progress ${type}"><b>${qty(value)} · ${fmtPct(pct)}</b><span><i style="width:${pct}%"></i></span></div>`;
  };
  const render = () => {
    if (!data) {
      container.innerHTML =
        '<section class="panel" role="status">' +
        esc(error || 'Wczytywanie danych Hali ze wspólnej bazy…') +
        '</section>';
      return;
    }
    const open = data.orders.filter((o) => !o.closed),
      visible = data.orders
        .filter((o) => showClosed || !o.closed)
        .filter(
          (o) =>
            orderFilter === 'all' ||
            (orderFilter === 'wip' && (o.wip1 > 0 || o.wip2 > 0)) ||
            (orderFilter === 'attention' && (o.wip1 < 0 || o.wip2 < 0)),
        )
        .sort(
          (a, b) =>
            a.closed - b.closed ||
            b.wip1 + b.wip2 - a.wip1 - a.wip2 ||
            a.name.localeCompare(b.name, 'pl'),
        );
    const w1 = open.reduce((n, o) => n + Math.max(0, o.wip1), 0),
      w2 = open.reduce((n, o) => n + Math.max(0, o.wip2), 0);
    const stageEntries = [data.bEntries, data.pEntries, data.gEntries],
      stageFields = ['produced', 'packed', 'produced'],
      stageLabels = [
        ['Etap 1 · Rolsiarka', 'roll'],
        ['Etap 2 · Pakowanie', 'pack'],
        ['Etap 3 · Klejenie', 'glue'],
      ];
    const now = today(),
      yesterday = shiftDate(now, -1),
      weekStart = shiftDate(now, -((new Date(`${now}T12:00:00`).getDay() + 6) % 7));
    const activity = stageEntries.map((entries, index) => {
      const field = stageFields[index],
        sum = (date) =>
          entries
            .filter((e) => String(e.date || '') === date)
            .reduce((n, e) => n + (Number(e[field]) || 0), 0),
        week = entries
          .filter((e) => String(e.date || '') >= weekStart && String(e.date || '') <= now)
          .reduce((n, e) => n + (Number(e[field]) || 0), 0);
      return { today: sum(now), yesterday: sum(yesterday), week };
    });
    const since = shiftDate(now, -6),
      wasteDefs = [
        {
          label: 'Etap 1 · Rolsiarka',
          type: 'roll',
          rows: data.bEntries
            .filter((e) => String(e.date || '') >= since && (Number(e.waste) || 0) > 0)
            .map((e) => [e.reason || 'Bez podanej przyczyny', Number(e.waste) || 0]),
        },
        {
          label: 'Etap 2 · Pakowanie',
          type: 'pack',
          rows: data.pEntries
            .filter(
              (e) =>
                String(e.date || '') >= since &&
                (Number(e.shortage) || 0) + (Number(e.cartonWaste) || 0) > 0,
            )
            .map((e) => [
              e.reason || 'Bez podanej przyczyny',
              (Number(e.shortage) || 0) + (Number(e.cartonWaste) || 0),
            ]),
        },
        {
          label: 'Etap 3 · Klejenie',
          type: 'glue',
          rows: data.gEntries
            .filter(
              (e) =>
                String(e.date || '') >= since &&
                (Number(e.wasteWrappers) || 0) +
                  (Number(e.wasteCartons) || 0) +
                  (Number(e.wasteFilters) || 0) +
                  (Number(e.wasteDisplay) || 0) >
                  0,
            )
            .map((e) => [
              e.componentReason || e.reason || 'Bez podanej przyczyny',
              (Number(e.wasteWrappers) || 0) +
                (Number(e.wasteCartons) || 0) +
                (Number(e.wasteFilters) || 0) +
                (Number(e.wasteDisplay) || 0),
            ]),
        },
      ];
    const wasteMarkup = wasteDefs
      .map((stage) => {
        const sums = new Map();
        for (const [reason, value] of stage.rows) sums.set(reason, (sums.get(reason) || 0) + value);
        return `<article class="hall-stage ${stage.type}"><h3>${stage.label}</h3>${
          sums.size
            ? `<ul class="hall-reasons">${[...sums]
                .sort((a, b) => b[1] - a[1])
                .map(
                  ([reason, value]) => `<li><span>${esc(reason)}</span><b>${qty(value)}</b></li>`,
                )
                .join('')}</ul>`
            : '<div class="hall-small">Brak odpadu w ostatnich 7 dniach.</div>'
        }</article>`;
      })
      .join('');
    const stageMarkup = activity
      .map(
        (a, i) =>
          `<article class="hall-stage ${stageLabels[i][1]}"><h3>${stageLabels[i][0]}</h3><dl><div><dt>Dziś</dt><dd class="hall-today">${qty(a.today)}</dd></div><div><dt>Wczoraj</dt><dd>${qty(a.yesterday)}</dd></div><div><dt>Ten tydzień</dt><dd>${qty(a.week)}</dd></div></dl></article>`,
      )
      .join('');
    const tableRows = visible
      .map((o) => {
        const flags = [];
        if (o.wip1 < 0) flags.push('Pakowanie przekroczyło produkcję');
        if (o.wip2 < 0) flags.push('Klejenie przekroczyło spakowaną ilość');
        const invCell = (key, value, cls) =>
          `<td class="hall-wip ${cls}">${qty(value)}${inventoryMode && !o.closed ? `<input class="hall-inv-input" type="number" min="0" step="1" inputmode="numeric" aria-label="Policzono ${key === 'wip1' ? 'WIP 1' : 'WIP 2'} dla ${esc(o.name)}" data-order="${esc(o.id)}" data-wip="${key}" value="${esc(inv[`${o.id}|${key}`]?.count ?? '')}">` : ''}</td>`;
        return `<tr class="${o.closed ? 'closed' : ''}"><td><strong class="hall-order">${esc(o.name)}</strong><small>${o.target ? `cel ${qty(o.target)} szt.` : 'bez celu'}${o.due ? ` · termin ${esc(o.due)}` : ''}${o.closed ? ' · zamknięte' : ''}${o.corrections.length ? `<br>korekty: ${esc(o.corrections.join(' · '))}` : ''}${flags.map((x) => `<span class="hall-tag">${esc(x)}</span>`).join('')}</small></td><td>${progress(o.roll, o.target, 'roll')}</td>${invCell('wip1', o.wip1, `${o.wip1 < 0 ? 'neg' : ''}`)}<td>${progress(o.packed, o.target, 'pack')}</td>${invCell('wip2', o.wip2, `w2 ${o.wip2 < 0 ? 'neg' : ''}`)}<td>${progress(o.glued, o.target, 'glue')}</td></tr>`;
      })
      .join('');
    const stockMarkup = stockTable(data);
    const stockWarnings = data.stock.length ? stockMarkup.shortages : 0;
    const machineRows = new Map();
    for (const entry of data.bEntries.filter((item) => String(item.date || '') === now)) {
      const key = `${entry.machine || 'Maszyna niepodana'} · zmiana ${entry.shift || '—'}`;
      const current = machineRows.get(key) || { produced: 0, waste: 0, entries: 0 };
      current.produced += Number(entry.produced) || 0;
      current.waste += Number(entry.waste) || 0;
      current.entries += 1;
      machineRows.set(key, current);
    }
    const machineMarkup = machineRows.size
      ? `<div class="hall-table-wrap"><table class="hall-table hall-compact-table"><thead><tr><th>Maszyna i zmiana</th><th>Wpisy</th><th>Wykonano</th><th>Odpad</th></tr></thead><tbody>${[
          ...machineRows,
        ]
          .sort((a, b) => a[0].localeCompare(b[0], 'pl'))
          .map(
            ([label, row]) =>
              `<tr><td><strong>${esc(label)}</strong></td><td>${qty(row.entries)}</td><td>${qty(row.produced)}</td><td>${qty(row.waste)}</td></tr>`,
          )
          .join('')}</tbody></table></div>`
      : '<div class="hall-empty">Brak wpisów Bobiny na dziś.</div>';
    const preservedFocus =
      container.contains(document.activeElement) &&
      document.activeElement.matches('.hall-inv-input');
    if (preservedFocus) return;
    container.innerHTML = `${style}<div class="hall"><header class="hall-head"><div><div class="eyebrow">PODSUMOWANIE PRODUKCJI · ETAPY 1–3</div><h1>Hala</h1><p>Wspólny podgląd zleceń, buforów WIP, produkcji i magazynu bobin.</p></div></header><section class="hall-kpis"><div class="hall-kpi"><b>${qty(open.length)}</b><span>zleceń otwartych</span></div><div class="hall-kpi roll"><b>${qty(w1)}</b><span>WIP 1 · rolki → pakowanie</span></div><div class="hall-kpi pack"><b>${qty(w2)}</b><span>WIP 2 · pakowanie → klejenie</span></div><div class="hall-kpi glue"><b>${stockMarkup.shortages}</b><span>braków bobin wg magazynu</span></div></section><div class="hall-toolbar"><span>Ostatni udany odczyt z bazy: ${lastRefreshAt ? lastRefreshAt.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'brak'}</span><div><label class="hall-filter-label">Pokaż zlecenia <select data-hall-filter aria-label="Filtr zleceń"><option value="all" ${orderFilter === 'all' ? 'selected' : ''}>Wszystkie</option><option value="wip" ${orderFilter === 'wip' ? 'selected' : ''}>Z WIP do dalszego etapu</option><option value="attention" ${orderFilter === 'attention' ? 'selected' : ''}>Wymagające sprawdzenia</option></select></label> <button type="button" data-hall-closed aria-pressed="${showClosed}">${showClosed ? 'Ukryj zamknięte' : 'Pokaż zamknięte'}</button> <button type="button" data-hall-inventory aria-pressed="${inventoryMode}">${inventoryMode ? 'Zakończ inwentaryzację' : 'Inwentaryzacja WIP'}</button></div></div>${error ? `<p role="alert" class="hall-notice">${esc(error)}</p>` : ''}${stockWarnings ? `<p class="hall-notice"><strong>Do sprawdzenia:</strong> magazyn Bobiny pokazuje braki dla ${qty(stockWarnings)} pozycji papieru. To ostrzeżenie dotyczy wyłącznie danych Bobiny dostępnych w tym widoku.</p>` : ''}${inventoryMode ? inventoryBar(open) : ''}<section class="hall-panel"><h2>Przepływ zleceń · Rolsiarka → Pakowanie → Klejenie</h2><p>Postęp każdego zlecenia i bufory oczekujące na kolejny etap. WIP 1 = wykonano na Bobinie − spakowano − braki rolek. WIP 2 = spakowano − wykonano w Klejeniu.</p><div class="hall-table-wrap"><table class="hall-table"><thead><tr><th>Zlecenie</th><th>Etap 1 · rolki</th><th>WIP 1</th><th>Etap 2 · pakowanie</th><th>WIP 2</th><th>Etap 3 · klejenie</th></tr></thead><tbody>${tableRows || '<tr><td colspan="6" class="hall-empty">Brak zleceń spełniających filtr.</td></tr>'}</tbody></table></div></section><section class="hall-panel"><h2>Zmiany i maszyny · Bobina</h2><p>Dzisiejsze wpisy produkcyjne pogrupowane według maszyny i zmiany.</p>${machineMarkup}</section><section class="hall-panel"><h2>Produkcja</h2><p>Dziś, wczoraj i bieżący tydzień na każdym etapie.</p><div class="hall-activity">${stageMarkup}</div></section><section class="hall-panel"><h2>Odpad według przyczyn</h2><p>Wpisy z ostatnich 7 dni, osobno dla każdego etapu.</p><div class="hall-waste">${wasteMarkup}</div></section><section class="hall-panel"><h2>Magazyn bobin</h2><p>Stan ze wspólnego spisu, potrzeba dla otwartych zleceń i saldo. To podgląd zgodny z modułem Bobina.</p>${stockMarkup.html}</section><p class="hall-foot">Widok odświeża się co 15 sekund. Inwentaryzacja jest wspólna i nie zmienia stanów WIP. Daty terminów zleceń nie są obecnie zwracane przez usługę Hali, więc nie oznaczamy tu zleceń jako opóźnionych.</p></div>`;
  };
  function inventoryBar(open) {
    const keys = open.flatMap((o) => ['wip1', 'wip2'].map((k) => `${o.id}|${k}`));
    let count = 0,
      d1 = 0,
      d2 = 0;
    for (const o of open) {
      for (const k of ['wip1', 'wip2']) {
        const rec = inv[`${o.id}|${k}`];
        if (rec) {
          count++;
          if (k === 'wip1') d1 += rec.count - o.wip1;
          else d2 += rec.count - o.wip2;
        }
      }
    }
    return `<div class="hall-invbar"><span>Inwentaryzacja: ${count} z ${keys.length} pozycji · różnica WIP 1: ${d1 > 0 ? '+' : ''}${qty(d1)} · WIP 2: ${d2 > 0 ? '+' : ''}${qty(d2)} (policzone − system)</span><button type="button" data-hall-clear>Wyczyść liczenie</button></div>`;
  }
  function stockTable(data) {
    const corrections = data.orders.map((o) => ({
      orderId: o.id,
      delta:
        Number(o.roll) -
        data.bEntries
          .filter((e) => e.orderId === o.id)
          .reduce((n, e) => n + Number(e.produced || 0), 0),
    }));
    const state = {
      orders: data.orders,
      entries: data.bEntries,
      corrections,
      stockWastePct: data.stockWastePct,
    };
    const list = onlineStock(state, data.stock).rows,
      shortages = list.filter((x) => x.current != null && x.current - x.need < 0).length;
    const html = list.length
      ? `<div class="hall-table-wrap"><table class="hall-table"><thead><tr><th>Typ papieru</th><th>Bobina [m]</th><th>Stan</th><th>Potrzeba</th><th>Bilans</th></tr></thead><tbody>${list
          .map((x) => {
            const bal = x.current == null ? null : x.current - x.need;
            return `<tr><td>${esc(x.paper)}</td><td>${qty(x.capacity)}</td><td>${x.current == null ? 'Niepoliczono' : qty(x.current) + ' szt.'}</td><td>${qty(x.need)} szt.</td><td class="hall-stock-status ${bal == null ? '' : bal < 0 ? 'bad' : 'ok'}">${bal == null ? 'Brak danych o stanie' : bal < 0 ? 'Brakuje ' + qty(-bal) : 'Zapas ' + qty(bal)}</td></tr>`;
          })
          .join('')}</tbody></table></div>`
      : '<div class="hall-empty">Brak danych magazynowych.</div>';
    return { html, shortages };
  }
  async function saveCount(order, stage, count) {
    if (saving || loading) return;
    saving = true;
    try {
      await sharedSession.client.request('rpc/mes2_hall_count', {
        method: 'POST',
        body: { p_order: order, p_stage: stage, p_quantity: count },
      });
      const key = order + '|' + stage;
      if (count == null) delete inv[key];
      else inv[key] = { count };
    } catch (e) {
      saving = false;
      await load();
      error = 'Nie udało się zapisać liczenia: ' + e.message;
      if (container.isConnected) render();
      return;
    } finally {
      saving = false;
    }
    await load();
  }
  const controller = new AbortController(),
    options = { signal: controller.signal };
  container.addEventListener(
    'click',
    async (event) => {
      if (event.target.closest('[data-hall-closed]')) {
        showClosed = !showClosed;
        render();
      }
      if (event.target.closest('[data-hall-inventory]')) {
        inventoryMode = !inventoryMode;
        render();
      }
      if (
        event.target.closest('[data-hall-clear]') &&
        confirm('Wyczyścić wspólne liczenie WIP dla widocznych otwartych zleceń?')
      ) {
        for (const o of data.orders.filter((x) => !x.closed))
          for (const stage of ['wip1', 'wip2'])
            if (inv[o.id + '|' + stage]) await saveCount(o.id, stage, null);
        render();
      }
    },
    options,
  );
  container.addEventListener(
    'change',
    (event) => {
      const filter = event.target.closest('[data-hall-filter]');
      if (filter) {
        orderFilter = filter.value;
        render();
        return;
      }
      const input = event.target.closest('.hall-inv-input');
      if (!input || !input.checkValidity()) return;
      void saveCount(
        input.dataset.order,
        input.dataset.wip,
        input.value === '' ? null : Number(input.value),
      );
    },
    options,
  );
  void load();
  const timer = setInterval(() => {
    if (!container.isConnected || !location.hash.includes('/hala')) {
      clearInterval(timer);
      controller.abort();
      return;
    }
    if (!document.hidden && !container.contains(document.activeElement)) void load();
  }, 15000);
  window.addEventListener(
    'hashchange',
    () => {
      clearInterval(timer);
      controller.abort();
    },
    { once: true, signal: controller.signal },
  );
}
