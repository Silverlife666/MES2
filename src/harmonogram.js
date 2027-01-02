import { scopedTasks, taskSwitch, canSeeAll } from './task-scope.js?v=mes2-59';
import { warnOptional } from './error-feedback.js?v=mes2-59';
import { sharedSession } from './shared-session.js?v=mes2-59';
import { displayEmployeeName } from './member-label.js?v=mes2-59';
// Plan produkcji współdzielony w projekcie testowym Supabase.
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=mes2-59';
import { loadVendorAsset } from './vendor-assets.js?v=mes2-59';

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const uid = () =>
  globalThis.crypto?.randomUUID?.() || `h-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const validDate = (value) =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  iso(new Date(`${value}T12:00:00`)) === value;
const dateLabel = (s) => {
  if (!validDate(s)) return '—';
  const [y, m, d] = s.split('-');
  return `${d}.${m}.${y}`;
};
const datePlus = (s, n) => {
  const d = new Date(`${s}T12:00:00`);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const mondayOf = (s) => {
  const d = new Date(`${s}T12:00:00`),
    offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return iso(d);
};
const dayNames = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const defaultState = () => ({
  format: 'emburn-mes-2-demo-harmonogram',
  version: 1,
  employees: [],
  assignments: [],
  workSaturday: false,
  lastModified: '—',
  lastModifiedBy: '—',
});

export async function mountHarmonogram(root) {
  let state = defaultState(),
    version = null,
    ready = false,
    saving = false,
    dirty = false;
  let week = mondayOf(today()),
    selectedDay = week,
    editId = '',
    orderFilter = '',
    notice = '',
    overdueActionId = '',
    overdueActionMode = '';
  const member = sharedSession.member,
    permissions = sharedSession.permissions,
    client = sharedSession.client;
  const mountToken = uid();
  root.dataset.scheduleMount = mountToken;
  root.innerHTML = '<section class="panel">Pobieranie planu produkcji…</section>';
  const current = () =>
    root.isConnected &&
    root.dataset.scheduleMount === mountToken &&
    location.hash.includes('/modul/harmonogram');
  let legacy = null;
  try {
    const x = JSON.parse(localStorage.getItem('emburn-mes-2-demo-harmonogram-v1') || 'null');
    if (Array.isArray(x?.assignments) && Array.isArray(x?.employees) && x.assignments.length)
      legacy = x;
  } catch {
    warnOptional('harmonogram: opcjonalna operacja nie powiodła się.');
  }
  const can = (key) => permissions.has(key);
  const edit = () => canSeeAll(sharedSession.member) && can('harmonogram.plan.edit'),
    people = () => canSeeAll(sharedSession.member) && can('harmonogram.people.manage'),
    pdf = () => can('harmonogram.export.pdf');
  function applySnapshot(result) {
    if (
      !result?.payload ||
      !Array.isArray(result.payload.employees) ||
      !Array.isArray(result.payload.assignments)
    )
      throw Error('Nieprawidłowa odpowiedź planu.');
    taskAlias = result.task_alias;
    state = {
      ...defaultState(),
      ...result.payload,
      lastModified: result.updated_at ? new Date(result.updated_at).toLocaleString('pl-PL') : '—',
      lastModifiedBy: result.updated_by || '—',
    };
    version = result.updated_at || null;
    ready = true;
  }
  async function load() {
    const result = await client.request('rpc/mes2_schedule_snapshot', { method: 'POST', body: {} });
    applySnapshot(result);
  }
  const save = async () => {
    if (saving || !ready) return;
    saving = true;
    root.inert = true;
    const payload = {
      employees: state.employees,
      assignments: state.assignments,
      workSaturday: state.workSaturday,
    };
    try {
      const result = await client.request('rpc/mes2_save_schedule_checked', {
        method: 'POST',
        body: { p_payload: payload, p_expected: version },
      });
      applySnapshot(result);
      dirty = false;
      notice = '';
    } catch (err) {
      notice = 'Nie zapisano zmian: ' + err.message;
      try {
        await load();
      } catch {
        ready = false;
      }
    } finally {
      saving = false;
      root.inert = false;
      if (current()) render();
    }
  };
  const shifts = [
    { id: '1', label: 'Zmiana 1 · 06:00–14:00' },
    { id: '2', label: 'Zmiana 2 · 14:00–22:00' },
  ];
  const days = () =>
    Array.from({ length: state.workSaturday ? 6 : 5 }, (_, i) => datePlus(week, i));
  const options = (xs, v) =>
    xs
      .map((x) => {
        const value = x && typeof x === 'object' ? (x.value ?? x.id ?? x.name ?? '') : x,
          label =
            x && typeof x === 'object' ? (x.label ?? x.name ?? value) : displayEmployeeName(x);
        return `<option value="${esc(value)}" ${String(value) === String(v) ? 'selected' : ''}>${esc(label)}</option>`;
      })
      .join('');
  const active = () => state.employees;
  const overduePanel = (items) => {
    if (!items.length) return '';
    const now = today();
    const age = (date) =>
      validDate(date)
        ? Math.round((new Date(`${now}T12:00:00`) - new Date(`${date}T12:00:00`)) / 86400000)
        : null;
    const rows = [...items].sort(
      (a, b) =>
        (validDate(a.date) ? a.date : '9999-12-31').localeCompare(
          validDate(b.date) ? b.date : '9999-12-31',
        ) || String(a.task).localeCompare(String(b.task), 'pl'),
    );
    const noDate = rows.filter((assignment) => !validDate(assignment.date)).length;
    return `<section class="panel office-overdue production-overdue" aria-labelledby="production-overdue-title">
      <header class="office-overdue-head"><div><div class="eyebrow">TERMINY · PLAN PRODUKCJI</div><h2 id="production-overdue-title">Zaległe zadania</h2><p>Po terminie lub bez terminu, od najstarszych.</p></div><span class="office-overdue-count">${rows.length} ${rows.length === 1 ? 'pozycja' : 'pozycji'}${noDate ? ` · ${noDate} bez terminu` : ''}</span></header>
      <div class="office-overdue-table-wrap"><table class="office-overdue-table"><thead><tr><th>Termin</th><th>Zadanie / zlecenie</th><th>Pracownik</th><th>Opóźnienie / status</th><th>Akcje</th></tr></thead><tbody>
      ${rows
        .map((assignment) => {
          const lateDays = age(assignment.date);
          const ageLabel =
            lateDays === null
              ? '<span class="office-delay no-date">Brak terminu</span>'
              : `<span class="office-delay ${lateDays >= 3 ? 'critical' : ''}">${lateDays} ${lateDays === 1 ? 'dzień' : 'dni'}</span>`;
          const actionButtons = edit()
            ? `<button type="button" data-overdue-edit="${esc(assignment.id)}">Edytuj</button><button type="button" data-overdue-reschedule="${esc(assignment.id)}">Przełóż</button><button type="button" data-overdue-block="${esc(assignment.id)}">${assignment.blocked ? 'Odblokuj' : 'Wstrzymaj'}</button><button type="button" data-overdue-complete="${esc(assignment.id)}">Wykonane</button>`
            : '—';
          return `<tr class="${assignment.blocked ? 'is-blocked' : ''}"><td class="office-overdue-date" data-label="Termin">${validDate(assignment.date) ? dateLabel(assignment.date) : 'Brak terminu'}<small>Zmiana ${esc(assignment.shift || '—')}</small></td><td data-label="Zadanie / zlecenie"><strong>${esc(assignment.task || 'Bez opisu')}</strong>${assignment.order ? `<small>Zlecenie: ${esc(assignment.order)}</small>` : ''}${assignment.blockedReason ? `<small class="production-block-reason">Wstrzymane: ${esc(assignment.blockedReason)}</small>` : ''}</td><td data-label="Pracownik">${esc(displayEmployeeName(assignment.employee || '—'))}</td><td data-label="Opóźnienie / status">${ageLabel}${assignment.blocked ? '<small class="production-blocked-label">Wstrzymane</small>' : ''}</td><td data-label="Akcje"><div class="office-overdue-actions">${actionButtons}</div></td></tr>`;
        })
        .join('')}
      </tbody></table></div></section>
      <dialog class="schedule-modal schedule-overdue-dialog" data-overdue-dialog aria-labelledby="overdue-dialog-title"><form class="schedule-overdue-form" data-overdue-form><header><h2 id="overdue-dialog-title" data-overdue-title></h2><button type="button" data-overdue-close aria-label="Zamknij">×</button></header><div class="schedule-overdue-dialog-body"><label data-overdue-date-wrap hidden>Nowy termin<input type="date" data-overdue-date></label><label data-overdue-reason-wrap hidden>Powód wstrzymania<textarea rows="3" maxlength="300" data-overdue-reason placeholder="Np. brak materiału lub oczekiwanie na decyzję"></textarea></label><p class="schedule-overdue-error" data-overdue-error role="alert" hidden></p><div class="schedule-overdue-actions"><button class="button" type="submit" data-overdue-submit>Zapisz</button><button type="button" data-overdue-close>Anuluj</button></div></div></form></dialog>`;
  };
  let taskAlias;
  function tasks() {
    return scopedTasks(state.assignments, sharedSession.member, taskAlias);
  }
  function render() {
    if (!days().includes(selectedDay)) selectedDay = week;
    const overdue = tasks().filter(
      (assignment) =>
        !assignment.completed && (!validDate(assignment.date) || assignment.date < today()),
    );
    const taskCount = tasks().filter((a) => days().includes(a.date)).length;
    const staffCount = new Set(
      tasks()
        .filter((a) => days().includes(a.date))
        .map((a) => a.employee),
    ).size;
    root.innerHTML = `${moduleHeading('Plan produkcji', null, 'Harmonogram tygodniowy · dane ze wspólnej bazy firmowej', 'PLANOWANIE PRODUKCJI')}${overduePanel(overdue)}
   <div class="schedule-layout"><aside class="panel schedule-side"><h2>Dane planu</h2><label>Tydzień planowania<input id="schedule-week" type="date" value="${week}"></label><label class="schedule-check"><input id="schedule-sat" type="checkbox" ${edit() ? '' : 'disabled'} ${state.workSaturday ? 'checked' : ''}> Pracująca sobota</label><h3>Pracownicy</h3><small>Podaj e-mail konta MES, aby wysyłać powiadomienia o zmianach przypisań.</small>${people() ? `<div class="schedule-add-person"><input id="schedule-new-person" placeholder="Imię i nazwisko"><button class="button" data-action="employee-add">Dodaj</button></div>` : ''}<div class="schedule-chips">${
     active()
       .map(
         (p, i) =>
           `<span>${esc(displayEmployeeName(p))} ${people() && edit() ? `<button title="Zmień e-mail konta i adres powiadomień" data-employee-edit="${i}">✎</button><button title="Usuń pracownika" data-employee-remove="${i}">×</button>` : ''} </span>`,
       )
       .join('') || '<small>Dodaj pracownika.</small>'
   }</div>
   ${
     edit()
       ? `<form id="schedule-form"><h3>${editId ? 'Edytuj przypisanie' : 'Nowe przypisanie'}</h3><label>Dzień<select name="date">${days()
           .map(
             (d) =>
               `<option value="${d}" ${selectedDay === d ? 'selected' : ''}>${dayNames[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]} · ${dateLabel(d)}</option>`,
           )
           .join(
             '',
           )}</select></label><div class="schedule-two"><label>Zmiana<select name="shift">${options(shifts, editId ? state.assignments.find((a) => a.id === editId)?.shift : '1')}</select></label><label>Pracownik<select name="employee">${options(active(), editId ? state.assignments.find((a) => a.id === editId)?.employee : active()[0] || '')}</select></label></div><label>Zadanie<input name="task" required maxlength="160" placeholder="np. Kręcenie Rolls Ritual" value="${esc(editId ? state.assignments.find((a) => a.id === editId)?.task : '')}"></label><label>Zlecenie<input name="order" maxlength="100" placeholder="np. ORD-001" value="${esc(editId ? state.assignments.find((a) => a.id === editId)?.order : '')}"></label><label>Uwagi<textarea name="notes" rows="3">${esc(editId ? state.assignments.find((a) => a.id === editId)?.notes : '')}</textarea></label><div class="schedule-actions"><button class="button" type="submit">${editId ? 'Zapisz zmiany' : 'Zapisz przypisanie'}</button>${editId ? '<button type="button" data-action="cancel-edit">Anuluj</button>' : '<button type="reset">Wyczyść formularz</button>'}</div></form>
`
       : ''
   }
   <p class="schedule-status" id="schedule-status" aria-live="polite">${esc(notice || 'Ostatnia zmiana: ' + state.lastModified)}</p></aside>
   <section class="panel schedule-board">${legacy && edit() && people() && legacy.assignments.some((a) => !state.assignments.some((b) => b.id === a.id)) ? '<p><button class="button" data-action="import-legacy">Przenieś brakujące przypisania z lokalnego planu</button></p>' : ''}<div class="schedule-board-head"><div><h2>Harmonogram tygodniowy</h2><p>${dateLabel(week)} – ${dateLabel(datePlus(week, days().length - 1))}</p><small>Ostatnia zmiana: ${esc(state.lastModified)} · ${esc(displayEmployeeName(state.lastModifiedBy))}</small></div><div class="schedule-toolbar"><label>Zakres PDF<select id="schedule-pdf-scope"><option value="week">Cały tydzień</option><option value="day">Jeden dzień</option></select></label><label id="schedule-pdf-day-wrap" hidden>Dzień do PDF<select id="schedule-pdf-day">${days()
     .map(
       (d) =>
         `<option value="${d}" ${selectedDay === d ? 'selected' : ''}>${dayNames[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]} · ${dateLabel(d)}</option>`,
     )
     .join(
       '',
     )}</select></label><label>Filtr zlecenia<input id="schedule-filter" value="${esc(orderFilter)}" placeholder="Wszystkie"></label>${pdf() ? '<button class="button" data-action="pdf">↓ Pobierz PDF</button>' : ''}</div></div><div class="schedule-metrics"><div><small>OKRES</small><b>${dateLabel(week)} – ${dateLabel(datePlus(week, days().length - 1))}</b></div><div><small>ZAPLANOWANE ZADANIA</small><b>${taskCount}</b></div><div><small>GENEROWANO</small><b>${new Date().toLocaleString('pl-PL')}</b></div><div><small>PRACOWNICY</small><b>${staffCount}</b></div></div><div class="schedule-grid"><div class="schedule-grid-head"><span>DZIEŃ</span>${shifts.map((s) => `<span>${esc(s.label)}</span>`).join('')}</div>${days()
     .map(
       (d) =>
         `<div class="schedule-day"><div class="schedule-date"><b>${dayNames[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]}</b><small>${dateLabel(d)}</small></div>${shifts
           .map((s) => {
             const list = tasks().filter(
               (a) =>
                 a.date === d &&
                 String(a.shift) === s.id &&
                 (!orderFilter ||
                   `${a.order} ${a.task}`.toLowerCase().includes(orderFilter.toLowerCase())),
             );
             return `<div class="schedule-cell" data-drop-date="${d}" data-drop-shift="${s.id}">${list.length ? list.map((a) => `<article class="schedule-task ${a.completed ? 'is-completed' : ''}" draggable="${edit()}" data-drag-id="${a.id}">${edit() ? '<span class="schedule-grip" title="Przeciągnij, aby zmienić dzień/zmianę">⠿</span>' : ''}<strong>${esc(displayEmployeeName(a.employee))}${a.order ? ` · ${esc(a.order)}` : ''}</strong><span>${esc(a.task)}</span>${a.completed ? '<small class="schedule-task-completed">Wykonane</small>' : ''}${a.notes ? `<small>${esc(a.notes)}</small>` : ''}${edit() ? `<div><button data-task-edit="${esc(a.id)}">Edytuj</button><button data-task-delete="${esc(a.id)}">Usuń</button></div>` : ''}</article>`).join('') : '<small class="schedule-empty">Brak zadań</small>'}</div>`;
           })
           .join('')}</div>`,
     )
     .join('')}</div></section></div>`;
    bindModuleLogout(root);
    taskSwitch(root, member, () => {
      editId = '';
      orderFilter = '';
      render();
    });
    bind();
  }
  function bind() {
    root.querySelector('#schedule-week').onchange = (e) => {
      week = mondayOf(e.target.value);
      selectedDay = week;
      render();
    };
    root.querySelector('#schedule-sat').onchange = (e) => {
      state.workSaturday = e.target.checked;
      save();
      render();
    };
    root.querySelector('#schedule-filter').oninput = (e) => {
      orderFilter = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const i = root.querySelector('#schedule-filter');
      i.focus();
      i.setSelectionRange(pos, pos);
    };
    root.querySelector('#schedule-pdf-scope').onchange = (e) => {
      root.querySelector('#schedule-pdf-day-wrap').hidden = e.target.value !== 'day';
    };
    root
      .querySelector('#schedule-pdf-day')
      ?.addEventListener('change', (e) => (selectedDay = e.target.value));

    const overdueDialog = root.querySelector('[data-overdue-dialog]');
    const openOverdueDialog = (id, mode) => {
      const assignment = state.assignments.find((item) => item.id === id);
      if (!assignment || !overdueDialog) return;
      overdueActionId = id;
      overdueActionMode = mode;
      const reschedule = mode === 'reschedule';
      root.querySelector('[data-overdue-title]').textContent = reschedule
        ? 'Przełóż zadanie'
        : 'Wstrzymaj zadanie';
      root.querySelector('[data-overdue-date-wrap]').hidden = !reschedule;
      root.querySelector('[data-overdue-reason-wrap]').hidden = reschedule;
      root.querySelector('[data-overdue-date]').value = validDate(assignment.date)
        ? assignment.date
        : today();
      root.querySelector('[data-overdue-reason]').value = assignment.blockedReason || '';
      root.querySelector('[data-overdue-error]').hidden = true;
      root.querySelector('[data-overdue-submit]').textContent = reschedule
        ? 'Zapisz termin'
        : 'Wstrzymaj zadanie';
      overdueDialog.showModal();
    };
    root.querySelectorAll('[data-overdue-close]').forEach((button) => {
      button.onclick = () => overdueDialog?.close();
    });
    root.querySelector('[data-overdue-form]')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const assignment = state.assignments.find((item) => item.id === overdueActionId);
      if (!assignment) return overdueDialog?.close();
      const error = root.querySelector('[data-overdue-error]');
      if (overdueActionMode === 'reschedule') {
        const nextDate = root.querySelector('[data-overdue-date]').value;
        if (!validDate(nextDate)) {
          error.textContent = 'Wybierz prawidłowy termin.';
          error.hidden = false;
          return;
        }
        assignment.date = nextDate;
        notice = 'Termin zadania został zmieniony.';
      } else {
        const reason = root.querySelector('[data-overdue-reason]').value.trim();
        if (!reason) {
          error.textContent = 'Wpisz powód wstrzymania zadania.';
          error.hidden = false;
          return;
        }
        assignment.blocked = true;
        assignment.blockedReason = reason;
        notice = 'Zadanie zostało wstrzymane.';
      }
      overdueDialog?.close();
      save();
      render();
    });
    root.querySelectorAll('[data-overdue-edit]').forEach((button) => {
      button.onclick = () => {
        const assignment = state.assignments.find((item) => item.id === button.dataset.overdueEdit);
        if (!assignment) return;
        editId = assignment.id;
        week = mondayOf(validDate(assignment.date) ? assignment.date : today());
        selectedDay = validDate(assignment.date) ? assignment.date : week;
        render();
        root
          .querySelector('#schedule-form')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
    });
    root.querySelectorAll('[data-overdue-reschedule]').forEach((button) => {
      button.onclick = () => openOverdueDialog(button.dataset.overdueReschedule, 'reschedule');
    });
    root.querySelectorAll('[data-overdue-block]').forEach((button) => {
      button.onclick = () => {
        const assignment = state.assignments.find(
          (item) => item.id === button.dataset.overdueBlock,
        );
        if (!assignment) return;
        if (assignment.blocked) {
          assignment.blocked = false;
          assignment.blockedReason = '';
          notice = 'Zadanie zostało odblokowane.';
          save();
          render();
        } else openOverdueDialog(assignment.id, 'block');
      };
    });
    root.querySelectorAll('[data-overdue-complete]').forEach((button) => {
      button.onclick = () => {
        const assignment = state.assignments.find(
          (item) => item.id === button.dataset.overdueComplete,
        );
        if (!assignment) return;
        assignment.completed = true;
        notice = 'Oznaczono zadanie jako wykonane.';
        save();
        render();
      };
    });

    if (root.querySelector('#schedule-form'))
      root.querySelector('#schedule-form').onsubmit = (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget),
          a = {
            id: editId || uid(),
            date: String(f.get('date')),
            shift: String(f.get('shift')),
            employee: String(f.get('employee')),
            task: String(f.get('task')).trim(),
            order: String(f.get('order')).trim(),
            notes: String(f.get('notes')).trim(),
            completed: Boolean(state.assignments.find((item) => item.id === editId)?.completed),
            blocked: Boolean(state.assignments.find((item) => item.id === editId)?.blocked),
            blockedReason:
              state.assignments.find((item) => item.id === editId)?.blockedReason || '',
            updatedAt: Date.now(),
          };
        if (!a.employee || !a.task) {
          notice = 'Wybierz pracownika i wpisz zadanie.';
          return render();
        }
        if (editId) {
          const i = state.assignments.findIndex((x) => x.id === editId);
          if (i >= 0) state.assignments[i] = a;
        } else state.assignments.push(a);
        selectedDay = a.date;
        editId = '';
        save();
        notice = 'Zapisywanie przypisania…';
        render();
      };
    root.querySelectorAll('[data-task-edit]').forEach(
      (b) =>
        (b.onclick = () => {
          editId = b.dataset.taskEdit;
          selectedDay = state.assignments.find((a) => a.id === editId)?.date || selectedDay;
          render();
        }),
    );
    root.querySelectorAll('[data-task-delete]').forEach(
      (b) =>
        (b.onclick = () => {
          state.assignments = state.assignments.filter((a) => a.id !== b.dataset.taskDelete);
          save();
          notice = 'Zapisywanie zmian…';
          render();
        }),
    );
    root.querySelectorAll('[data-employee-remove]').forEach(
      (b) =>
        (b.onclick = () => {
          const name = state.employees[+b.dataset.employeeRemove];
          if (state.assignments.some((a) => a.employee === name)) {
            notice = `Najpierw usuń przypisania pracownika ${name}.`;
            render();
            return;
          }
          state.employees.splice(+b.dataset.employeeRemove, 1);
          save();
          render();
        }),
    );
    root.querySelectorAll('[data-employee-edit]').forEach(
      (b) =>
        (b.onclick = () => {
          const i = +b.dataset.employeeEdit,
            next = prompt('Nowy e-mail konta / adres powiadomień', state.employees[i]);
          if (next?.trim()) {
            const old = state.employees[i];
            state.employees[i] = next.trim();
            state.assignments.forEach((a) => {
              if (a.employee === old) a.employee = next.trim();
            });
            save();
            render();
          }
        }),
    );
    root.querySelector('[data-action="employee-add"]')?.addEventListener('click', () => {
      const i = root.querySelector('#schedule-new-person'),
        name = i.value.trim();
      if (!name) return;
      if (state.employees.some((x) => x.toLowerCase() === name.toLowerCase())) {
        notice = 'Taki pracownik już istnieje.';
        return render();
      }
      state.employees.push(name);
      save();
      render();
    });
    root.querySelectorAll('[data-action="cancel-edit"]').forEach(
      (b) =>
        (b.onclick = () => {
          editId = '';
          render();
        }),
    );
    root.querySelector('[data-action="import-legacy"]')?.addEventListener('click', () => {
      if (
        !legacy ||
        !edit() ||
        !people() ||
        !confirm(
          'Przenieść brakujące przypisania i pracowników z lokalnej kopii? Istniejące przypisania pozostaną bez zmian.',
        )
      )
        return;
      const ids = new Set(state.assignments.map((a) => a.id));
      for (const a of legacy.assignments) {
        if (a?.id && !ids.has(a.id) && a.date && a.employee && a.task) {
          state.assignments.push(a);
          ids.add(a.id);
          if (!state.employees.includes(a.employee)) state.employees.push(a.employee);
        }
      }
      save();
      render();
    });
    root.querySelector('[data-action="pdf"]')?.addEventListener('click', () => exportPdf());
    root.querySelector('#schedule-form')?.addEventListener('input', () => {
      dirty = true;
    });
    root.querySelectorAll('.schedule-task[draggable="true"]').forEach(
      (card) =>
        (card.ondragstart = (e) => {
          e.dataTransfer.setData('text/plain', card.dataset.dragId);
          e.dataTransfer.effectAllowed = 'move';
        }),
    );
    root.querySelectorAll('[data-drop-date]').forEach((cell) => {
      cell.ondragover = (e) => {
        e.preventDefault();
        cell.classList.add('drop-target');
      };
      cell.ondragleave = () => cell.classList.remove('drop-target');
      cell.ondrop = (e) => {
        e.preventDefault();
        cell.classList.remove('drop-target');
        const a = state.assignments.find((x) => x.id === e.dataTransfer.getData('text/plain'));
        if (a) {
          a.date = cell.dataset.dropDate;
          a.shift = cell.dataset.dropShift;
          save();
          notice = 'Przeniesiono przypisanie.';
          render();
        }
      };
    });
  }
  async function exportPdf() {
    const scope = root.querySelector('#schedule-pdf-scope')?.value || 'week';
    if (scope === 'day')
      selectedDay = root.querySelector('#schedule-pdf-day')?.value || selectedDay;
    const printedDays = days().filter((d) => scope !== 'day' || d === selectedDay),
      list = tasks().filter(
        (a) =>
          printedDays.includes(a.date) &&
          (!orderFilter ||
            `${a.order || ''} ${a.task || ''}`.toLowerCase().includes(orderFilter.toLowerCase())),
      );
    try {
      await loadVendorAsset('jspdf');
    } catch {
      notice = 'Generator PDF nie jest dostępny.';
      render();
      return;
    }
    const { jsPDF } = window.jspdf,
      pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    let font = 'helvetica';
    try {
      const r = await fetch('./vendor/bobina-font.ttf');
      if (r.ok) {
        const bytes = new Uint8Array(await r.arrayBuffer());
        let binary = '';
        for (const b of bytes) binary += String.fromCharCode(b);
        pdf.addFileToVFS('ScheduleFont.ttf', btoa(binary));
        pdf.addFont('ScheduleFont.ttf', 'Schedule', 'normal');
        pdf.addFont('ScheduleFont.ttf', 'Schedule', 'bold');
        font = 'Schedule';
      }
    } catch {
      warnOptional('harmonogram: opcjonalna operacja nie powiodła się.');
    }
    const pageW = 297,
      left = 17.6,
      right = 17.6,
      total = pageW - left - right,
      dayW = 41,
      shiftW = (total - dayW) / 2,
      tableTop = 68,
      footerY = 200,
      title = scope === 'day' ? 'HARMONOGRAM PRODUKCJI - DZIEN' : 'HARMONOGRAM PRODUKCJI - TYDZIEN';
    const setFont = (size, bold = false, color = [20, 38, 61]) => {
      pdf.setFont(font, bold ? 'bold' : 'normal');
      pdf.setFontSize(size);
      pdf.setTextColor(...color);
    };
    const pageHeader = () => {
      pdf.setFillColor(18, 59, 105);
      pdf.rect(left, 10, total, 29, 'F');
      setFont(8, true, [207, 221, 238]);
      pdf.text('KALKULATOR PRODUKCJI', left + 6, 17);
      setFont(18, true, [255, 255, 255]);
      pdf.text(title, left + 6, 27);
      setFont(10, true, [255, 255, 255]);
      pdf.text('HARMONOGRAM', pageW - right - 44, 22);
      pdf.setFillColor(240, 245, 250);
      pdf.rect(left, 43, total, 17, 'F');
      setFont(7, true, [97, 115, 137]);
      pdf.text('OKRES', left + 5, 49);
      setFont(10, true);
      const period =
        scope === 'day'
          ? dateLabel(selectedDay)
          : `${dateLabel(printedDays[0])} - ${dateLabel(printedDays.at(-1))}`;
      pdf.text(period, left + 5, 56);
      return tableTop;
    };
    const tableHeader = (y) => {
      pdf.setFillColor(18, 59, 105);
      pdf.rect(left, y, total, 9, 'F');
      setFont(7.5, true, [255, 255, 255]);
      pdf.text('DZIEN', left + 4, y + 5.8);
      pdf.text('ZMIANA 1  /  06:00-14:00', left + dayW + 4, y + 5.8);
      pdf.text('ZMIANA 2  /  14:00-22:00', left + dayW + shiftW + 4, y + 5.8);
      return y + 9;
    };
    let y = pageHeader();
    y = tableHeader(y);
    const block = (rows, width) => {
      if (!rows.length) return [{ main: ['-'], detail: [] }];
      return rows.map((a) => ({
        main: pdf.splitTextToSize(
          `${displayEmployeeName(a.employee || '—')} - ${a.task || ''}`,
          width - 10,
        ),
        detail: pdf.splitTextToSize(
          `${a.order || 'bez zlecenia'}${a.notes ? ` / ${a.notes}` : ''}`,
          width - 10,
        ),
      }));
    };
    const drawCell = (x, y, w, h, items, shade = false) => {
      pdf.setFillColor(...(shade ? [249, 251, 253] : [255, 255, 255]));
      pdf.rect(x, y, w, h, 'F');
      pdf.setDrawColor(202, 216, 231);
      pdf.setLineWidth(0.25);
      pdf.rect(x, y, w, h, 'S');
      let cy = y + 6;
      for (const item of items) {
        setFont(8.2, true);
        for (const line of item.main) {
          pdf.text(line, x + 4, cy);
          cy += 3.8;
        }
        if (item.detail.length) {
          setFont(7.1, false, [91, 111, 135]);
          for (const line of item.detail) {
            pdf.text(line, x + 4, cy);
            cy += 3.3;
          }
        }
        cy += 2.2;
      }
    };
    for (let di = 0; di < printedDays.length; di++) {
      const d = printedDays[di],
        daily = list.filter((a) => a.date === d),
        s1 = daily.filter((a) => String(a.shift) === '1'),
        s2 = daily.filter((a) => String(a.shift) === '2'),
        b1 = block(s1, shiftW),
        b2 = block(s2, shiftW),
        height = Math.max(
          18,
          Math.max(
            b1.reduce((n, x) => n + x.main.length * 3.8 + x.detail.length * 3.3 + 2.2, 0),
            b2.reduce((n, x) => n + x.main.length * 3.8 + x.detail.length * 3.3 + 2.2, 0),
          ) + 8,
        );
      if (y + height > footerY - 6) {
        for (let p = 1; p <= pdf.getNumberOfPages(); p++) {
          pdf.setPage(p);
          pdf.setDrawColor(198, 213, 229);
          pdf.line(left, footerY, total + left, footerY);
          setFont(6.7, false, [97, 115, 137]);
          pdf.text('Kalkulator produkcji / Harmonogram operacyjny', left, footerY + 4);
          pdf.text(`Strona ${p}`, pageW - right - 8, footerY + 4, { align: 'right' });
        }
        pdf.addPage();
        y = pageHeader();
        y = tableHeader(y);
      }
      pdf.setFillColor(225, 238, 250);
      pdf.rect(left, y, dayW, height, 'F');
      pdf.setDrawColor(202, 216, 231);
      pdf.rect(left, y, dayW, height, 'S');
      setFont(9.2, true);
      pdf.text(
        dayNames[(new Date(`${d}T12:00:00`).getDay() + 6) % 7].toLocaleUpperCase('pl-PL'),
        left + 4,
        y + 7,
      );
      setFont(7.5, true);
      pdf.text(dateLabel(d), left + 4, y + 13);
      drawCell(left + dayW, y, shiftW, height, b1, di % 2 === 1);
      drawCell(left + dayW + shiftW, y, shiftW, height, b2, di % 2 === 1);
      y += height;
    }
    for (let p = 1; p <= pdf.getNumberOfPages(); p++) {
      pdf.setPage(p);
      pdf.setDrawColor(198, 213, 229);
      pdf.line(left, footerY, total + left, footerY);
      setFont(6.7, false, [97, 115, 137]);
      pdf.text('Kalkulator produkcji / Harmonogram operacyjny', left, footerY + 4);
      pdf.text(`Strona ${p}`, pageW - right - 8, footerY + 4, { align: 'right' });
    }
    pdf.save(
      `${scope === 'day' ? 'harmonogram_dzien' : 'harmonogram_tydzien'}_${scope === 'day' ? selectedDay : week}.pdf`,
    );
    notice = 'Pobrano tabelaryczny harmonogram PDF.';
    render();
  }
  try {
    await load();
    if (!current()) return;
    render();
    const timer = setInterval(async () => {
      if (!current()) {
        clearInterval(timer);
        return;
      }
      if (saving || dirty || root.contains(document.activeElement) || editId) return;
      try {
        const result = await client.request('rpc/mes2_schedule_snapshot', {
          method: 'POST',
          body: {},
        });
        if (
          result.updated_at !== version &&
          !saving &&
          !dirty &&
          !root.contains(document.activeElement)
        ) {
          applySnapshot(result);
          render();
        }
      } catch {
        /* Zachowaj ostatni widok do kolejnego odświeżenia. */
      }
    }, 30000);
  } catch (err) {
    if (current())
      root.innerHTML = `${moduleHeading('Plan produkcji', null, 'Harmonogram tygodniowy', 'PLANOWANIE PRODUKCJI')}<section class="panel" role="alert">Nie udało się pobrać planu: ${esc(err.message)} <button class="button" id="schedule-retry">Spróbuj ponownie</button></section>`;
    bindModuleLogout(root);
    root.querySelector('#schedule-retry')?.addEventListener('click', () => mountHarmonogram(root));
  }
}
