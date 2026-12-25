import { shiftTable } from './bobina-shift-table.js?v=shifts-1';
import { shiftGroups, shiftBounds } from './bobina-shifts.js?v=firmowe-20261223-18';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const key = (d, s, m) => JSON.stringify([d, String(s), m]);
const defaults = ['06:00-14:00', '14:00-22:00', '22:00-06:00'];
export function mountOnlineShifts(
  root,
  { entries, shifts, config = {}, paperField, can, client, refresh, employeeName = (id) => id },
) {
  const all = can('bobina.shift.read_all'),
    write = can('bobina.shift.add'),
    configure = can('bobina.config');
  const times =
    Array.isArray(config.shiftTimes) && config.shiftTimes.length === 3
      ? config.shiftTimes
      : defaults;
  const norms = Array.isArray(config.shiftNorms)
    ? config.shiftNorms
    : Object.entries(config.norms || {}).map(([machine, value]) => ({
        machine,
        paper: '',
        value: Number(value),
      }));
  const records = [...shifts].sort(
    (a, b) =>
      String(a.created_at).localeCompare(String(b.created_at)) ||
      String(a.id).localeCompare(String(b.id)),
  );
  const unique = new Map(),
    counts = new Map();
  for (const s of records) {
    const k = key(s.day, s.shift, s.machine);
    unique.set(k, { key: k, hours: Number(s.hours), confirmed: !!s.confirmed });
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const actual = entries.map((e) => ({
    date: e.day,
    shift: String(e.shift),
    machine: e.machine,
    produced: Number(e.produced) || 0,
    downMinutes: Number(e.downtime_minutes) || 0,
    paper: e.paper,
    employee: e.employee_id,
  }));
  const productionKeys = new Set(actual.map((e) => key(e.date, e.shift, e.machine)));
  // Zmiana w zestawieniu powstaje wyłącznie z wpisów produkcyjnych.
  // Zapisany czas jest przypisany do istniejącej grupy i pozostaje w bazie.
  const rows = shiftGroups({
    entries: actual,
    shifts: [...unique.values()],
    shiftTimes: times,
    shiftNorms: norms,
    shiftThreshold: config.suspPct ?? 60,
  });
  const accepted = rows.filter((g) => !g.flag && productionKeys.has(g.key)),
    hours = accepted.reduce((n, g) => n + g.effective, 0),
    made = accepted.reduce((n, g) => n + g.produced, 0);
  root.innerHTML = `<section class="panel bobina-shifts-view"><h2>${all ? 'Czas pracy i normy zmian' : 'Moje zmiany'}</h2>
 <p class="panel-note">Zmiany oznaczone „do sprawdzenia” są pomijane przy wyliczaniu wydajności zbiorczej. Dostęp do edycji zależy od uprawnień.</p>
 ${all ? `<p>Wydajność zbiorcza zaakceptowanych zmian: <strong>${hours ? (made / hours).toFixed(1) + ' szt./h' : '—'}</strong> · Pominięto zmian do sprawdzenia: ${rows.filter((g) => g.flag).length}</p>` : ''}
 ${shiftTable(rows, { employeeName, counts, canConfirm: write && all, editable: () => write && all })}
 ${write ? `<form id="shift-online-form" class="demo-form bobina-shift-form"><label>Data<input name="day" type="date" required></label><label>Zmiana<select name="shift"><option>1</option><option>2</option><option>3</option></select></label><label>Maszyna<input name="machine" required maxlength="100"></label><label>Czas pracy [h]<input name="hours" type="number" min="0.25" max="24" step="0.01" required></label><button class="button">Ustaw czas pracy</button></form>` : ''}
 <p id="shift-online-status" role="status"></p></section>
 ${
   configure
     ? `<section class="panel bobina-shifts-view"><h2>Konfiguracja norm i zmian</h2>
 <form id="shift-online-norm" class="demo-form bobina-shift-form"><label>Maszyna<input name="machine" required maxlength="100"></label><label>Papier (puste = wszystkie)${paperField({ all: true, value: '' })}</label><label>Norma [szt./h], 0 usuwa<input name="value" type="number" min="0" step="any" required></label><button class="button">Zapisz normę</button></form>
 <p>${norms.map((n) => esc(n.machine) + ' / ' + esc(n.paper || 'wszystkie') + ': ' + esc(n.value) + ' szt./h').join('<br>') || 'Brak norm.'}</p>
 <form id="shift-online-config" class="demo-form bobina-shift-form">${times.map((t, i) => `<label>Zmiana ${i + 1}<input name="time${i}" value="${esc(t)}" required></label>`).join('')}
 <label>Próg [%], 0 wyłącza<input name="threshold" type="number" min="0" max="100" step="1" value="${esc(config.suspPct ?? 60)}" required></label><button class="button">Zapisz ustawienia</button></form></section>`
     : ''
 }`;
  const status = root.querySelector('#shift-online-status');
  const from = root.querySelector('[data-shift-from]'),
    to = root.querySelector('[data-shift-to]');
  const filter = () => {
    let visible = 0;
    root.querySelectorAll('[data-shift-row]').forEach((row) => {
      const show =
        (!from.value || row.dataset.day >= from.value) &&
        (!to.value || row.dataset.day <= to.value);
      row.hidden = !show;
      if (show) visible++;
    });
    root.querySelector('.shift-empty').hidden = visible > 0 || rows.length === 0;
  };
  from.addEventListener('change', filter);
  to.addEventListener('change', filter);
  root.querySelector('[data-shift-clear]').onclick = () => {
    from.value = '';
    to.value = '';
    filter();
  };
  const dialog = root.querySelector('.shift-dialog'),
    editForm = dialog.querySelector('form');
  let editing = null;
  root.querySelectorAll('[data-edit-shift]').forEach(
    (b) =>
      (b.onclick = () => {
        editing = rows[Number(b.dataset.editShift)];
        if (!editing) return;
        dialog.querySelector('[data-shift-description]').textContent =
          editing.date + ' · zmiana ' + editing.shift + ' · ' + editing.machine;
        editForm.elements.hours.value = editing.hours;
        editForm.elements.hours.max = editing.bounds.duration;
        dialog.showModal();
      }),
  );
  dialog.querySelector('[data-shift-cancel]').onclick = () => dialog.close();
  editForm.onsubmit = (e) => {
    e.preventDefault();
    const hours = Number(editForm.elements.hours.value);
    if (!editing || !Number.isFinite(hours) || hours < 0.25 || hours > editing.bounds.duration)
      return;
    dialog.close();
    save(editing.date, editing.shift, editing.machine, hours);
  };
  root.querySelectorAll('[data-confirm-index]').forEach(
    (b) =>
      (b.onclick = () => {
        const g = rows[Number(b.dataset.confirmIndex)];
        if (g) save(g.date, g.shift, g.machine, g.bounds.duration, true);
      }),
  );
  const run = async (resource, body) => {
    try {
      await client.request(resource, { method: 'POST', body });
      await refresh('Zapisano ustawienia zmian.');
    } catch (e) {
      status.textContent = e.message;
    }
  };
  const save = (day, shift, machine, hours, confirmed = false) =>
    run('rpc/mes2_save_shift', {
      p_day: day,
      p_shift: Number(shift),
      p_machine: machine,
      p_hours: hours,
      p_confirmed: confirmed,
    });
  root.querySelector('#shift-online-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      day = f.get('day'),
      shift = f.get('shift'),
      h = Number(f.get('hours')),
      bounds = shiftBounds(day, shift, times);
    if (!productionKeys.has(key(day, shift, String(f.get('machine')).trim()))) {
      status.textContent = 'Brak wpisów produkcyjnych dla tej daty, zmiany i maszyny.';
      return;
    }
    if (!bounds || h < 0.25 || h > bounds.duration) {
      status.textContent = 'Czas musi mieścić się w długości zmiany.';
      return;
    }
    save(day, shift, String(f.get('machine')).trim(), h);
  });

  const saveConfig = (c) => run('rpc/mes2_save_bobina_config', { p_config: c });
  root.querySelector('#shift-online-norm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      machine = String(f.get('machine')).trim(),
      paper = String(f.get('paper')).trim(),
      value = Number(f.get('value')),
      updated = norms.filter((n) => n.machine !== machine || (n.paper || '') !== paper);
    if (value > 0) updated.push({ machine, paper, value });
    saveConfig({ ...config, shiftNorms: updated });
  });
  root.querySelector('#shift-online-config')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      shiftTimes = [0, 1, 2].map((i) => String(f.get('time' + i))),
      suspPct = Number(f.get('threshold'));
    if (!shiftTimes.every((t, i) => shiftBounds('2026-01-01', i + 1, shiftTimes))) {
      status.textContent = 'Sprawdź godziny zmian.';
      return;
    }
    saveConfig({ ...config, shiftTimes, suspPct });
  });
}
