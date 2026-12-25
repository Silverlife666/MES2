const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const defaults = ['06:00-14:00', '14:00-22:00', '22:00-06:00'];
const configs = (state) =>
  Array.isArray(state.shiftTimes) && state.shiftTimes.length === 3 ? state.shiftTimes : defaults;
const minutes = (s) => {
  const m = /^(\d{2}):(\d{2})$/.exec(s);
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
};
export function shiftBounds(date, shift, times = defaults) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date),
    n = Number(shift);
  if (!match || ![1, 2, 3].includes(n)) return null;
  const t = String(times[n - 1] || '').split('-'),
    a = minutes(t[0]),
    b = minutes(t[1]);
  if (a === null || b === null) return null;
  const start = new Date(+match[1], +match[2] - 1, +match[3], 0, a);
  if (
    start.getFullYear() !== +match[1] ||
    start.getMonth() !== +match[2] - 1 ||
    start.getDate() !== +match[3]
  )
    return null;
  const duration = ((b - a + 1440) % 1440 || 1440) / 60;
  return { start, end: new Date(start.getTime() + duration * 3600000), duration };
}
export function shiftGroups(state, now = Date.now()) {
  const map = new Map(),
    records = Array.isArray(state.shifts) ? state.shifts : [],
    norms = Array.isArray(state.shiftNorms) ? state.shiftNorms : [];
  for (const e of state.entries) {
    const bounds = shiftBounds(e.date, String(e.shift), configs(state));
    if (!bounds || !e.machine) continue;
    const key = JSON.stringify([e.date, String(e.shift), e.machine]),
      g = map.get(key) || {
        key,
        date: e.date,
        shift: String(e.shift),
        machine: e.machine,
        produced: 0,
        down: 0,
        standard: 0,
        missing: false,
        people: new Set(),
        bounds,
      };
    g.produced += Number(e.produced) || 0;
    g.down += Number(e.downMinutes) || 0;
    if (e.employee) g.people.add(e.employee);
    const specific = norms.find((n) => n.machine === e.machine && n.paper && n.paper === e.paper),
      general = norms.find((n) => n.machine === e.machine && !n.paper),
      norm = Number(specific?.value || general?.value) || 0;
    if (norm > 0) g.standard += (Number(e.produced) || 0) / norm;
    else g.missing = true;
    map.set(key, g);
  }
  const rows = [...map.values()];
  for (const g of rows) {
    g.record = records.find((r) => r.key === g.key);
    g.hours = g.record?.hours ?? g.bounds.duration;
    g.effective = Math.max(0, g.hours - g.down / 60);
    g.rate = g.effective ? g.produced / g.effective : 0;
    g.ended = g.bounds.end.getTime() < now;
    g.defaultHours = g.record?.hours == null;
  }
  for (const g of rows) {
    const samples = rows
        .filter((x) => x.machine === g.machine && x.defaultHours && x.ended && x.produced > 0)
        .map((x) => x.rate)
        .sort((a, b) => a - b),
      median = samples.length >= 5 ? samples[Math.floor(samples.length / 2)] : 0;
    g.reference = g.missing ? median : g.standard > 0 ? g.produced / g.standard : 0;
    g.ratio = g.missing
      ? median > 0
        ? g.rate / median
        : null
      : g.effective
        ? g.standard / g.effective
        : null;
    g.source = g.missing ? (median ? 'mediana' : 'brak normy') : 'norma';
    const threshold = Number(state.shiftThreshold ?? 60) / 100;
    g.flag = !!(
      threshold > 0 &&
      g.ratio !== null &&
      g.defaultHours &&
      g.ended &&
      !g.record?.confirmed &&
      g.ratio < threshold
    );
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.shift.localeCompare(b.shift));
}
export function mountOperatorShifts(root, getState, commit, refresh, getEmployee, setEmployee) {
  const employee = getEmployee(),
    rows = employee ? shiftGroups(getState()).filter((g) => g.people.has(employee)) : [];
  root.innerHTML = `<section class="panel"><h2>Moje zmiany — test</h2><p class="panel-note">Wpisz nazwę testowego pracownika identyczną jak we wpisie. Tożsamość nie jest zweryfikowana; tej funkcji nie wolno używać jako zabezpieczenia.</p><form id="test-identity" class="demo-form"><label>Pracownik testowy<input name="employee" maxlength="100" value="${esc(employee)}" required></label><button>Wybierz w teście</button></form><div class="table-wrap"><table><thead><tr><th>Data</th><th>Zmiana</th><th>Maszyna</th><th>Czas pracy</th><th>Akcja</th></tr></thead><tbody>${rows.map((g) => `<tr><td>${esc(g.date)}</td><td>${esc(g.shift)}</td><td>${esc(g.machine)}</td><td>${g.hours} h</td><td>${Date.now() <= g.bounds.end.getTime() + 86400000 ? `<button type="button" data-op-shift="${esc(g.key)}">Zmień czas</button> ${Date.now() >= g.bounds.start.getTime() && Date.now() < g.bounds.end.getTime() ? `<button type="button" data-op-end="${esc(g.key)}">Kończę pracę</button>` : ''}` : 'Po terminie — właściciel lub administrator'}</td></tr>`).join('') || '<tr><td colspan="5">Brak zmian dla wybranego pracownika.</td></tr>'}</tbody></table></div><p id="op-shift-status" role="status"></p></section>`;
  root.querySelector('#test-identity').addEventListener('submit', (e) => {
    e.preventDefault();
    setEmployee(String(new FormData(e.currentTarget).get('employee')).trim());
    refresh('Wybrano pracownika testowego.');
  });
  function save(key, endNow) {
    const s = getState(),
      g = shiftGroups(s).find((x) => x.key === key && x.people.has(getEmployee())),
      out = root.querySelector('#op-shift-status'),
      now = Date.now();
    if (!g || now > g.bounds.end.getTime() + 86400000) {
      out.textContent = 'Zmiana niedostępna lub minął termin edycji.';
      return;
    }
    let hours;
    if (endNow) {
      if (now < g.bounds.start.getTime() || now >= g.bounds.end.getTime()) {
        out.textContent = 'Zmiana teraz nie trwa.';
        return;
      }
      hours = Math.max(0.25, Math.round(((now - g.bounds.start.getTime()) / 3600000) * 4) / 4);
      if (!confirm(`Zakończyć testową pracę po ${hours} h?`)) return;
    } else {
      const value = prompt(
        `Podaj czas pracy w godzinach (0,25–${g.bounds.duration}).`,
        String(g.hours),
      );
      if (value === null) return;
      hours = Number(value.replace(',', '.'));
      if (!Number.isFinite(hours) || hours < 0.25 || hours > g.bounds.duration) {
        out.textContent = 'Nieprawidłowy czas pracy.';
        return;
      }
    }
    const all = Array.isArray(s.shifts) ? s.shifts : [];
    if (
      commit({
        ...s,
        shifts: [
          ...all.filter((x) => x.key !== g.key),
          { key: g.key, date: g.date, shift: g.shift, machine: g.machine, hours },
        ],
      })
    )
      refresh('Zapisano czas zmiany testowej.');
  }
  root
    .querySelectorAll('[data-op-shift]')
    .forEach((b) => b.addEventListener('click', () => save(b.dataset.opShift, false)));
  root
    .querySelectorAll('[data-op-end]')
    .forEach((b) => b.addEventListener('click', () => save(b.dataset.opEnd, true)));
}
export function mountShifts(root, getState, commit, refresh, privileged, isAdmin) {
  const state = getState(),
    rows = shiftGroups(state),
    cfg = configs(state),
    norms = Array.isArray(state.shiftNorms) ? state.shiftNorms : [],
    accepted = rows.filter((g) => !g.flag),
    hours = accepted.reduce((n, g) => n + g.effective, 0),
    produced = accepted.reduce((n, g) => n + g.produced, 0);
  root.innerHTML = `<section class="panel"><h2>Czas pracy i normy zmian — test</h2><p class="panel-note">Zmiany oznaczone „do sprawdzenia” są pomijane przy wyliczaniu wydajności zbiorczej. Operatorzy nie mają tu dostępu do zestawienia ani edycji historii; role są wyłącznie symulowane.</p><p>Wydajność zbiorcza zaakceptowanych zmian: <strong>${hours ? (produced / hours).toFixed(1) + ' szt./h' : '—'}</strong> · Pominięto zmian do sprawdzenia: ${rows.length - accepted.length}</p><div class="table-wrap"><table><thead><tr><th>Data</th><th>Zmiana</th><th>Maszyna</th><th>Wykonano</th><th>Godziny</th><th>Przestój [min]</th><th>szt./h</th><th>% odniesienia</th><th>Status</th><th></th></tr></thead><tbody>${rows.map((g) => `<tr><td>${esc(g.date)}</td><td>${esc(g.shift)}</td><td>${esc(g.machine)}</td><td>${g.produced}</td><td>${g.hours}</td><td>${g.down}</td><td>${g.effective ? g.rate.toFixed(1) : '—'}</td><td>${g.ratio === null ? '—' : (g.ratio * 100).toFixed(0) + '%'} (${g.source})</td><td>${g.flag ? 'Do sprawdzenia' : g.record?.confirmed ? 'Potwierdzona' : g.defaultHours ? 'Domyślny czas' : 'Czas ustawiony'}</td><td>${g.flag ? `<button type="button" data-confirm-shift="${esc(g.key)}">Potwierdź pełną</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="10">Brak wpisów.</td></tr>'}</tbody></table></div><form id="shift-form" class="demo-form"><label>Data<input name="date" type="date" required></label><label>Zmiana<select name="shift"><option>1</option><option>2</option><option>3</option></select></label><label>Maszyna<input name="machine" maxlength="100" required></label><label>Czas pracy [h]<input name="hours" type="number" min="0.25" step="0.01" required></label><button class="button">Ustaw czas w teście</button></form><p id="shift-status" role="status"></p></section><section class="panel" id="shift-settings"><h2>Konfiguracja norm i zmian — test</h2><form id="norm-form" class="demo-form"><label>Maszyna<input name="machine" maxlength="100" required></label><label>Papier (puste = wszystkie)<input name="paper" maxlength="100"></label><label>Norma [szt./h], 0 usuwa<input name="value" type="number" min="0" step="any" required></label><button class="button">Zapisz normę</button></form><p>${norms.map((n) => `${esc(n.machine)} / ${esc(n.paper || 'wszystkie')}: ${n.value} szt./h`).join('<br>') || 'Brak norm.'}</p><form id="shift-config" class="demo-form">${cfg.map((t, i) => `<label>Zmiana ${i + 1}<input name="time${i}" value="${esc(t)}" pattern="[0-9]{2}:[0-9]{2}-[0-9]{2}:[0-9]{2}" required></label>`).join('')}<label>Próg [%], 0 wyłącza<input name="threshold" type="number" min="0" max="100" step="1" value="${esc(state.shiftThreshold ?? 60)}" required></label><button class="button">Zapisz ustawienia</button></form></section>`;
  const status = (msg) => {
    root.querySelector('#shift-status').textContent = msg;
  };
  if (!isAdmin()) root.querySelector('#shift-settings').hidden = true;
  root.querySelector('#shift-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!privileged()) return;
    const f = new FormData(e.currentTarget),
      date = String(f.get('date')),
      shift = String(f.get('shift')),
      machine = String(f.get('machine')).trim(),
      hours = Number(f.get('hours')),
      bounds = shiftBounds(date, shift, configs(getState())),
      key = JSON.stringify([date, shift, machine]);
    if (
      !bounds ||
      !rows.some((r) => r.key === key) ||
      !Number.isFinite(hours) ||
      hours < 0.25 ||
      hours > bounds.duration
    ) {
      status('Wybierz istniejącą zmianę oraz czas od 0,25 do jej długości.');
      return;
    }
    const s = getState(),
      all = Array.isArray(s.shifts) ? s.shifts : [];
    if (
      commit({
        ...s,
        shifts: [...all.filter((x) => x.key !== key), { key, date, shift, machine, hours }],
      })
    )
      refresh('Zapisano testowy czas zmiany.');
  });
  root.querySelectorAll('[data-confirm-shift]').forEach((button) =>
    button.addEventListener('click', () => {
      if (!privileged()) return;
      const g = shiftGroups(getState()).find((x) => x.key === button.dataset.confirmShift);
      if (!g || !g.flag) return;
      const s = getState(),
        all = Array.isArray(s.shifts) ? s.shifts : [];
      if (
        commit({
          ...s,
          shifts: [
            ...all.filter((x) => x.key !== g.key),
            { key: g.key, date: g.date, shift: g.shift, machine: g.machine, confirmed: true },
          ],
        })
      )
        refresh('Potwierdzono pełną zmianę testową.');
    }),
  );
  root.querySelector('#norm-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!isAdmin()) return;
    const f = new FormData(e.currentTarget),
      machine = String(f.get('machine')).trim(),
      paper = String(f.get('paper')).trim(),
      value = Number(f.get('value'));
    if (!machine || !Number.isFinite(value) || value < 0) return;
    const s = getState(),
      old = Array.isArray(s.shiftNorms) ? s.shiftNorms : [],
      updated = old.filter((n) => n.machine !== machine || n.paper !== paper);
    if (value > 0) updated.push({ machine, paper, value });
    if (commit({ ...s, shiftNorms: updated })) refresh('Zapisano normę testową.');
  });
  root.querySelector('#shift-config').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!isAdmin()) return;
    const f = new FormData(e.currentTarget),
      times = [0, 1, 2].map((i) => String(f.get('time' + i))),
      threshold = Number(f.get('threshold'));
    if (
      !times.every((t, i) => shiftBounds('2026-01-01', String(i + 1), times)) ||
      !Number.isInteger(threshold) ||
      threshold < 0 ||
      threshold > 100
    ) {
      status('Sprawdź godziny oraz próg od 0 do 100%.');
      return;
    }
    if (commit({ ...getState(), shiftTimes: times, shiftThreshold: threshold }))
      refresh('Zapisano ustawienia testowe.');
  });
}
