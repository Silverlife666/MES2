import { needsTaskReview, validTaskDate as validDate } from './task-dates.js?v=mes2-60';
import { scopedTasks, taskSwitch, canSeeAll, allTasks } from './task-scope.js?v=mes2-60';
import { warnOptional } from './error-feedback.js?v=mes2-60';
import { refreshFailed, refreshRecovered } from './error-feedback.js?v=mes2-60';
import { sharedSession } from './shared-session.js?v=mes2-60';
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=mes2-60';
import { displayEmployeeName } from './member-label.js?v=mes2-60';
import { loadVendorAsset } from './vendor-assets.js?v=mes2-60';
const KEY = 'emburn-mes-2-demo-harmonogram-biuro-v1';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const uid = () =>
  globalThis.crypto?.randomUUID?.() || `b-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const label = (d) => {
  const [y, m, day] = String(d).split('-');
  return `${day}.${m}.${y}`;
};
const plus = (date, n) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const monday = (date) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return iso(d);
};
const weekdays = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
const defaults = () => ({
  format: 'emburn-mes-2-office-schedule',
  version: 1,
  employees: [],
  assignments: [],
  workSaturday: false,
  lastModified: '—',
  lastModifiedBy: '—',
});

export async function mountDostawy(root) {
  let state = defaults(),
    version = null,
    saving = false,
    dirty = false,
    ready = false;
  let week = monday(iso(new Date())),
    scope = 'week',
    sub = '',
    filter = '',
    personFilter = '',
    editing = '',
    notice = '',
    overdueActionId = '';
  const client = sharedSession.client,
    permissions = sharedSession.permissions;
  const edit = () => canSeeAll(sharedSession.member) && permissions.has('dostawy.plan.edit'),
    manage = () => canSeeAll(sharedSession.member) && permissions.has('dostawy.people.manage'),
    pdfAllowed = () => permissions.has('dostawy.export.pdf');
  let legacy = null;
  try {
    const x = JSON.parse(localStorage.getItem('emburn-mes-2-demo-harmonogram-biuro-v1') || 'null');
    if (Array.isArray(x?.employees) && Array.isArray(x?.assignments)) legacy = x;
  } catch {
    warnOptional('dostawy: opcjonalna operacja nie powiodła się.');
  }
  const token = uid();
  root.dataset.officeMount = token;
  const current = () =>
    root.isConnected && root.dataset.officeMount === token && location.hash === '#/modul/dostawy';
  root.innerHTML = '<section class="panel">Pobieranie harmonogramu…</section>';
  function apply(result) {
    if (!Array.isArray(result?.payload?.employees) || !Array.isArray(result?.payload?.assignments))
      throw Error('Nieprawidłowa odpowiedź harmonogramu.');
    taskAlias = result.task_alias;
    state = {
      ...defaults(),
      ...result.payload,
      lastModified: result.updated_at ? new Date(result.updated_at).toLocaleString('pl-PL') : '—',
      lastModifiedBy: result.updated_by || '—',
    };
    version = result.updated_at || null;
    ready = true;
  }
  async function load() {
    apply(await client.request('rpc/mes2_office_snapshot', { method: 'POST', body: {} }));
  }
  const save = async () => {
    if (saving || !ready) return;
    saving = true;
    root.inert = true;
    try {
      apply(
        await client.request('rpc/mes2_office_save', {
          method: 'POST',
          body: {
            p_payload: {
              employees: state.employees,
              assignments: state.assignments,
              workSaturday: state.workSaturday,
            },
            p_expected: version,
          },
        }),
      );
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
  const days = () => Array.from({ length: state.workSaturday ? 6 : 5 }, (_, i) => plus(week, i));
  const taskStatus = (a) => {
    if (a.completed) return ['is-done', 'WYKONANE'];
    if (a.blocked) return ['is-blocked', 'WSTRZYMANE'];
    const today = iso(new Date()),
      diff = Math.round(
        (new Date(`${a.date}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000,
      );
    return diff < 0
      ? ['is-late', diff <= -3 ? 'ZALEGŁE' : 'DO NADROBIENIA']
      : diff === 0
        ? ['is-today', 'DZISIAJ']
        : ['is-upcoming', 'ZAPLANOWANE'];
  };
  const displayDays = () => {
    const all = days();
    if (scope === 'day') {
      const wanted = sub || all[0];
      return all.filter((d) => d === wanted);
    }
    if (scope === 'month') {
      const base = new Date(`${week}T12:00:00`),
        month = Number(sub || base.getMonth()),
        year = base.getFullYear(),
        out = [];
      for (let day = 1; day <= new Date(year, month + 1, 0).getDate(); day++) {
        const d = new Date(year, month, day, 12),
          dow = d.getDay();
        if (dow !== 0 && (state.workSaturday || dow !== 6)) out.push(iso(d));
      }
      return out;
    }
    return all;
  };
  const visible = () => {
    const ds = displayDays(),
      q = filter.trim().toLocaleLowerCase('pl'),
      who = personFilter;
    return tasks().filter(
      (a) =>
        ds.includes(a.date) &&
        (!who || a.employee === who) &&
        (!q || `${a.employee} ${a.task} ${a.order} ${a.notes}`.toLocaleLowerCase('pl').includes(q)),
    );
  };
  const overduePanel = (items) => {
    if (!items.length) return '';
    const now = iso(new Date()),
      age = (d) => Math.round((new Date(now + 'T12:00:00') - new Date(d + 'T12:00:00')) / 86400000);
    const rows = [...items].sort(
      (a, b) =>
        (validDate(a.date) ? a.date : '9999-12-31').localeCompare(
          validDate(b.date) ? b.date : '9999-12-31',
        ) ||
        (a.time || '').localeCompare(b.time || '') ||
        String(a.task).localeCompare(String(b.task), 'pl'),
    );
    const undated = rows.filter((a) => !validDate(a.date)).length;
    return `<section class="panel office-overdue" aria-labelledby="office-overdue-title">
   <header class="office-overdue-head"><div><div class="eyebrow">TERMINY · HARMONOGRAM BIURO</div><h2 id="office-overdue-title">Zaległe zadania</h2><p>Otwarte po terminie lub bez terminu.</p></div><span class="office-overdue-count">${rows.length} ${rows.length === 1 ? 'zadanie' : 'zadań'}${undated ? ` · ${undated} bez terminu` : ''}</span></header>
   <div class="office-overdue-table-wrap"><table class="office-overdue-table"><thead><tr><th>Termin</th><th>Zadanie / dostawa</th><th>Osoba / firma</th><th>Opóźnienie / status</th><th>Akcje</th></tr></thead><tbody>
   ${rows
     .map((a) => {
       const n = validDate(a.date) ? age(a.date) : null;
       return `<tr class="${a.blocked ? 'is-blocked' : ''}"><td class="office-overdue-date" data-label="Termin">${n === null ? 'Brak terminu' : esc(label(a.date))}<small>${a.isFlex ? 'Bez godziny' : esc(a.time || 'Bez godziny')}</small></td><td data-label="Zadanie / dostawa"><strong>${esc(a.task)}</strong>${a.order ? `<small>Zlecenie: ${esc(a.order)}</small>` : ''}${a.blockedReason ? `<small class="production-block-reason">Wstrzymane: ${esc(a.blockedReason)}</small>` : ''}</td><td data-label="Osoba / firma">${esc(displayEmployeeName(a.employee || '—'))}</td><td data-label="Opóźnienie / status"><span class="office-delay ${n >= 3 ? 'critical' : ''}">${n === null ? 'Bez terminu' : `${n} ${n === 1 ? 'dzień' : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 'dni' : 'dni'}`}</span>${a.blocked ? '<small class="production-blocked-label">Wstrzymane</small>' : ''}</td><td data-label="Akcje"><div class="office-overdue-actions">${edit() ? `<button type="button" data-edit="${esc(a.id)}">Edytuj</button><button type="button" data-office-reschedule="${esc(a.id)}">Przełóż</button><button type="button" data-office-block="${esc(a.id)}">${a.blocked ? 'Odblokuj' : 'Wstrzymaj'}</button><button type="button" data-complete-task="${esc(a.id)}">Wykonane</button>` : '—'}</div></td></tr>`;
     })
     .join('')}
   </tbody></table></div></section>
   <dialog class="schedule-modal schedule-overdue-dialog" data-office-action-dialog aria-labelledby="office-action-title"><form class="schedule-overdue-form" data-office-action-form><header><h2 id="office-action-title" data-office-action-title></h2><button type="button" data-office-action-close aria-label="Zamknij">×</button></header><div class="schedule-overdue-dialog-body"><label data-office-date-wrap hidden>Nowy termin<input type="date" data-office-date></label><label data-office-reason-wrap hidden>Powód wstrzymania<textarea rows="3" maxlength="300" data-office-reason placeholder="Np. brak dostawy lub oczekiwanie na decyzję"></textarea></label><p class="schedule-overdue-error" data-office-action-error role="alert" hidden></p><div class="schedule-overdue-actions"><button class="button" type="submit" data-office-action-submit>Zapisz</button><button type="button" data-office-action-close>Anuluj</button></div></div></form></dialog>`;
  };
  let taskAlias;
  function tasks() {
    return scopedTasks(state.assignments, sharedSession.member, taskAlias);
  }
  function render() {
    const day = iso(new Date());
    const overdue = tasks().filter((a) => needsTaskReview(a, day));
    if (scope === 'month') {
      if (!Number.isInteger(Number(sub)) || Number(sub) < 0 || Number(sub) > 11)
        sub = String(new Date(`${week}T12:00:00`).getMonth());
    } else if (!days().includes(sub)) sub = days()[0];
    const ds = displayDays(),
      items = visible(),
      people = [...state.employees].sort((a, b) => a.localeCompare(b, 'pl'));
    const formItem = state.assignments.find((a) => a.id === editing) || {};
    root.innerHTML = `${moduleHeading('Harmonogram - Biuro', null, 'Zadania, dostawy i terminy · widok dzienny, tygodniowy i miesięczny', 'PLANOWANIE · OBSZAR BIUROWY')}${overduePanel(overdue)}
  <div class="office-layout"><aside class="panel office-side"><h2>Dane harmonogramu</h2><label>Data od<input id="office-week" type="date" value="${week}"></label><label class="schedule-check"><input id="office-sat" type="checkbox" ${edit() ? '' : 'disabled'} ${state.workSaturday ? 'checked' : ''}> Pracująca sobota</label>
    <h3>Osoba / firma</h3>${manage() ? `<div class="office-add-person"><input id="office-person-new" placeholder="Nazwa firmy lub imię"><button class="button" data-action="person-add">Dodaj</button></div>` : ''}<div class="schedule-chips">${people.map((p, i) => `<span>${esc(displayEmployeeName(p))} ${manage() && edit() ? `<button type="button" title="Edytuj osobę / firmę" data-person-edit="${i}">✎</button><button type="button" title="Usuń" data-person-delete="${i}">×</button>` : ''} </span>`).join('') || '<small>Brak osób i firm.</small>'}</div>
    ${
      edit()
        ? `<form id="office-form"><h3>${editing ? 'Edytuj pozycję' : 'Nowe zadanie / dostawa'}</h3><label>Dzień<select name="date">${days()
            .map(
              (d) =>
                `<option value="${d}" ${d === (formItem.date || sub) ? 'selected' : ''}>${weekdays[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]} · ${label(d)}</option>`,
            )
            .join('')}</select></label>
    <div class="schedule-two"><label>Godzina<input name="time" type="time" value="${esc(formItem.time || '08:00')}" ${formItem.isFlex ? 'disabled' : ''}></label><label>Osoba / firma<select name="employee">${people.map((p) => `<option value="${esc(p)}" ${p === (formItem.employee || people[0]) ? 'selected' : ''}>${esc(displayEmployeeName(p))}</option>`).join('')}</select></label></div>
    <label class="schedule-check"><input name="isFlex" type="checkbox" ${formItem.isFlex ? 'checked' : ''}> Zadanie elastyczne (bez godziny)</label><label>Opis zadania / dostawy<input name="task" required maxlength="180" placeholder="np. Dostawa filtrów / wysyłka" value="${esc(formItem.task || '')}"></label><label>Numer zlecenia / ID<input name="order" maxlength="120" placeholder="np. ORD-001" value="${esc(formItem.order || '')}"></label><label>Uwagi<textarea name="notes" rows="3">${esc(formItem.notes || '')}</textarea></label><div class="schedule-actions"><button class="button" type="submit">${editing ? 'Zapisz zmiany' : 'Zapisz pozycję'}</button>${editing ? '<button type="button" data-action="cancel">Anuluj</button>' : '<button type="reset">Wyczyść formularz</button>'}</div></form>
`
        : ''
    }
    ${edit() && manage() ? `<hr><h3>Połączenia i przenoszenie danych</h3><div class="schedule-actions vertical">${legacy && (legacy.assignments.some((a) => a.id && !state.assignments.some((b) => b.id === a.id)) || legacy.employees.some((n) => typeof n === 'string' && !state.employees.includes(n))) ? '<button data-action="legacy-import">Przenieś brakujące dane z lokalnego harmonogramu</button>' : ''}<button class="button" data-action="shared-packing-import">Pobierz dostawy z bazy Packing List</button><label class="button file-button">Dostawy z archiwum Packing List<input id="office-packing-import" type="file" accept="application/json"></label><button data-action="export-json">Eksportuj JSON</button><label class="button file-button">Importuj JSON<input id="office-import" type="file" accept="application/json"></label><button class="danger" data-action="clear">Wyczyść plan</button></div>` : ''}
    <p class="schedule-status" aria-live="polite">${esc(notice || 'Ostatnia zmiana: ' + state.lastModified)}</p></aside>
    <section class="panel office-board"><div class="schedule-board-head"><div><h2>Widok harmonogramu</h2><p>${ds.length ? `${label(ds[0])}${ds.length > 1 ? ` – ${label(ds.at(-1))}` : ''}` : '—'}</p><small>Ostatnia zmiana: ${esc(state.lastModified)} · ${esc(displayEmployeeName(state.lastModifiedBy))}</small></div><div class="schedule-toolbar"><label>Wyświetl zakres<select id="office-scope"><option value="day" ${scope === 'day' ? 'selected' : ''}>1 dzień</option><option value="week" ${scope === 'week' ? 'selected' : ''}>Cały tydzień</option><option value="month" ${scope === 'month' ? 'selected' : ''}>Miesiąc</option></select></label><label>Wybór dnia / miesiąca<select id="office-sub"><option value="">${scope === 'month' ? 'Bieżący miesiąc' : 'Pierwszy dzień'}</option>${
      scope === 'month'
        ? Array.from(
            { length: 12 },
            (_, i) =>
              `<option value="${i}" ${Number(sub) === i ? 'selected' : ''}>${new Date(2026, i, 1).toLocaleString('pl-PL', { month: 'long' })}</option>`,
          )
        : days()
            .map(
              (d) =>
                `<option value="${d}" ${sub === d ? 'selected' : ''}>${weekdays[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]} · ${label(d)}</option>`,
            )
            .join('')
    }</select></label><label>Osoba / firma<select id="office-filter-person"><option value="">Wszystkie</option>${people.map((p) => `<option value="${esc(p)}" ${personFilter === p ? 'selected' : ''}>${esc(displayEmployeeName(p))}</option>`).join('')}</select></label><label>Szukaj / filtr<input id="office-filter" value="${esc(filter)}" placeholder="Zadanie, ID, uwagi..."></label>${pdfAllowed() ? '<button class="button" data-action="pdf">↓ Pobierz PDF</button>' : ''}</div></div>
    <div class="schedule-metrics"><div><small>OKRES</small><b>${ds.length ? `${label(ds[0])}${ds.length > 1 ? ` – ${label(ds.at(-1))}` : ''}` : '—'}</b></div><div><small>ZAPLANOWANE POZYCJE</small><b>${items.length}</b></div><div><small>OSOBY / FIRMY</small><b>${new Set(items.map((a) => a.employee)).size}</b></div><div><small>WYKONANE</small><b>${items.filter((a) => a.completed).length}</b></div></div>
    <div class="office-grid"><div class="office-grid-head"><span>DZIEŃ</span><span>HARMONOGRAM ZADAŃ I DOSTAW</span></div>${ds
      .map((d) => {
        const row = items
          .filter((a) => a.date === d)
          .sort(
            (a, b) =>
              (a.isFlex ? 1 : 0) - (b.isFlex ? 1 : 0) || (a.time || '').localeCompare(b.time || ''),
          );
        return `<article class="office-day" data-date="${d}"><div class="office-date"><b>${weekdays[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]}</b><small>${label(d)}</small></div><div class="office-tasks">${
          row.length
            ? row
                .map((a) => {
                  const [stateClass, stateLabel] = taskStatus(a);
                  return `<div class="office-task ${stateClass}"><div class="office-task-main"><span class="office-time">${a.isFlex ? 'FLEX' : esc(a.time || '—')}</span><strong>${esc(displayEmployeeName(a.employee))}</strong><span>— ${esc(a.task)}</span><small>${esc(a.order || 'bez numeru')}${a.notes ? ` · ${esc(a.notes)}` : ''}${a.blockedReason ? ` · Wstrzymane: ${esc(a.blockedReason)}` : ''}</small></div><div class="office-task-actions"><span class="office-state">${stateLabel}</span><label title="Oznacz jako wykonane"><input type="checkbox" data-complete="${esc(a.id)}" ${edit() ? '' : 'disabled'} ${a.completed ? 'checked' : ''}> Gotowe</label>${edit() ? `<button data-edit="${esc(a.id)}">Edytuj</button><button data-office-toggle-block="${esc(a.id)}">${a.blocked ? 'Odblokuj' : 'Wstrzymaj'}</button><button data-delete="${esc(a.id)}">Usuń</button>` : ''}</div></div>`;
                })
                .join('')
            : '<span class="schedule-empty">Brak zaplanowanych zadań</span>'
        }</div></article>`;
      })
      .join('')}</div></section></div>`;
    taskSwitch(root, sharedSession.member, () => {
      editing = '';
      personFilter = '';
      filter = '';
      render();
    });
    if (!allTasks(sharedSession.member)) {
      root.querySelectorAll('[data-action="clear"]').forEach((button) => (button.hidden = true));
      root.querySelector('#office-filter-person').closest('label').hidden = true;
    }
    bindModuleLogout(root);
    root.querySelectorAll('[data-complete-task]').forEach(
      (b) =>
        (b.onclick = () => {
          if (!edit()) return;
          const a = state.assignments.find((x) => x.id === b.dataset.completeTask);
          if (a) {
            a.completed = true;
            notice = 'Zapisywanie wykonania…';
            save();
            render();
          }
        }),
    );
    const officeActionDialog = root.querySelector('[data-office-action-dialog]');
    const openOfficeAction = (id, mode) => {
      const assignment = state.assignments.find((item) => item.id === id);
      if (!assignment || !officeActionDialog) return;
      overdueActionId = id;
      const reschedule = mode === 'reschedule';
      root.querySelector('[data-office-action-title]').textContent = reschedule
        ? 'Przełóż zadanie'
        : 'Wstrzymaj zadanie';
      root.querySelector('[data-office-date-wrap]').hidden = !reschedule;
      root.querySelector('[data-office-reason-wrap]').hidden = reschedule;
      root.querySelector('[data-office-date]').value = assignment.date || iso(new Date());
      root.querySelector('[data-office-reason]').value = assignment.blockedReason || '';
      root.querySelector('[data-office-action-error]').hidden = true;
      root.querySelector('[data-office-action-submit]').textContent = reschedule
        ? 'Zapisz termin'
        : 'Wstrzymaj zadanie';
      officeActionDialog.dataset.mode = mode;
      officeActionDialog.showModal();
    };
    root.querySelectorAll('[data-office-action-close]').forEach((button) => {
      button.onclick = () => officeActionDialog?.close();
    });
    root.querySelectorAll('[data-office-reschedule]').forEach((button) => {
      button.onclick = () => openOfficeAction(button.dataset.officeReschedule, 'reschedule');
    });
    root.querySelectorAll('[data-office-block], [data-office-toggle-block]').forEach((button) => {
      button.onclick = () => {
        const id = button.dataset.officeBlock || button.dataset.officeToggleBlock;
        const assignment = state.assignments.find((item) => item.id === id);
        if (!assignment) return;
        if (assignment.blocked) {
          assignment.blocked = false;
          assignment.blockedReason = '';
          notice = 'Zadanie zostało odblokowane.';
          save();
          render();
        } else openOfficeAction(assignment.id, 'block');
      };
    });
    root.querySelector('[data-office-action-form]')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const assignment = state.assignments.find((item) => item.id === overdueActionId);
      if (!assignment) return officeActionDialog?.close();
      const error = root.querySelector('[data-office-action-error]');
      if (officeActionDialog?.dataset.mode === 'reschedule') {
        const nextDate = root.querySelector('[data-office-date]').value;
        if (!nextDate) {
          error.textContent = 'Wybierz nowy termin.';
          error.hidden = false;
          return;
        }
        assignment.date = nextDate;
        notice = 'Termin zadania został zmieniony.';
      } else {
        const reason = root.querySelector('[data-office-reason]').value.trim();
        if (!reason) {
          error.textContent = 'Wpisz powód wstrzymania zadania.';
          error.hidden = false;
          return;
        }
        assignment.blocked = true;
        assignment.blockedReason = reason;
        notice = 'Zadanie zostało wstrzymane.';
      }
      officeActionDialog?.close();
      save();
      render();
    });
    const updateDate = () => {
      week = monday(root.querySelector('#office-week').value || iso(new Date()));
      if (scope === 'day') sub = days()[0];
      render();
    };
    root.querySelector('#office-week').onchange = updateDate;
    root.querySelector('#office-sat').onchange = (e) => {
      state.workSaturday = e.target.checked;
      save();
      render();
    };
    root.querySelector('#office-scope').onchange = (e) => {
      scope = e.target.value;
      sub = scope === 'month' ? String(new Date(`${week}T12:00:00`).getMonth()) : days()[0];
      render();
    };
    root.querySelector('#office-sub').onchange = (e) => {
      sub = e.target.value;
      render();
    };
    root.querySelector('#office-filter').oninput = (e) => {
      filter = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const i = root.querySelector('#office-filter');
      i.focus();
      i.setSelectionRange(pos, pos);
    };
    root.querySelector('#office-filter-person').onchange = (e) => {
      personFilter = e.target.value;
      render();
    };
    if (root.querySelector('#office-form'))
      root.querySelector('#office-form').onsubmit = (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget),
          a = {
            id: editing || uid(),
            date: String(f.get('date')),
            time: f.get('isFlex') ? '' : String(f.get('time') || ''),
            isFlex: f.has('isFlex'),
            employee: String(f.get('employee') || ''),
            task: String(f.get('task') || '').trim(),
            order: String(f.get('order') || '').trim(),
            notes: String(f.get('notes') || '').trim(),
            completed: editing ? Boolean(formItem.completed) : false,
            blocked: editing ? Boolean(formItem.blocked) : false,
            blockedReason: editing ? String(formItem.blockedReason || '') : '',
          };
        if (!a.employee || !a.task) {
          notice = 'Wpisz osobę / firmę i opis pozycji.';
          return render();
        }
        if (editing) state.assignments = state.assignments.map((x) => (x.id === editing ? a : x));
        else state.assignments.push(a);
        sub = a.date;
        editing = '';
        save();
        notice = 'Zapisywanie pozycji…';
        render();
      };
    if (root.querySelector('[name=isFlex]'))
      root.querySelector('[name=isFlex]').onchange = (e) =>
        (root.querySelector('[name=time]').disabled = e.target.checked);
    root.querySelectorAll('[data-edit]').forEach(
      (b) =>
        (b.onclick = () => {
          editing = b.dataset.edit;
          sub = state.assignments.find((a) => a.id === editing)?.date || sub;
          week = monday(sub);
          scope = 'week';
          render();
          root.querySelector('#office-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }),
    );
    root.querySelectorAll('[data-delete]').forEach(
      (b) =>
        (b.onclick = () => {
          if (confirm('Usunąć tę pozycję?')) {
            state.assignments = state.assignments.filter((a) => a.id !== b.dataset.delete);
            save();
            notice = 'Usunięto pozycję.';
            render();
          }
        }),
    );
    root.querySelectorAll('[data-complete]').forEach(
      (c) =>
        (c.onchange = () => {
          const a = state.assignments.find((x) => x.id === c.dataset.complete);
          if (a) {
            a.completed = c.checked;
            save();
            render();
          }
        }),
    );
    root.querySelectorAll('[data-person-edit]').forEach(
      (b) =>
        (b.onclick = () => {
          const i = +b.dataset.personEdit,
            old = [...state.employees].sort((a, b) => a.localeCompare(b, 'pl'))[i],
            next = prompt('Nowa nazwa osoby / firmy', old);
          if (next?.trim() && next.trim() !== old) {
            state.employees = state.employees.map((x) => (x === old ? next.trim() : x));
            state.assignments.forEach((a) => {
              if (a.employee === old) a.employee = next.trim();
            });
            save();
            notice = 'Zmieniono nazwę osoby / firmy.';
            render();
          }
        }),
    );
    root.querySelectorAll('[data-person-delete]').forEach(
      (b) =>
        (b.onclick = () => {
          const old = [...state.employees].sort((a, b) => a.localeCompare(b, 'pl'))[
            +b.dataset.personDelete
          ];
          if (state.assignments.some((a) => a.employee === old)) {
            notice = 'Usuń lub przypisz ponownie pozycje tej osoby przed usunięciem.';
            render();
            return;
          }
          state.employees = state.employees.filter((x) => x !== old);
          save();
          render();
        }),
    );
    root.querySelector('[data-action="person-add"]')?.addEventListener('click', () => {
      const el = root.querySelector('#office-person-new'),
        name = el.value.trim();
      if (!name) return;
      if (state.employees.some((x) => x.toLocaleLowerCase('pl') === name.toLocaleLowerCase('pl'))) {
        notice = 'Taka osoba lub firma już istnieje.';
        return render();
      }
      state.employees.push(name);
      save();
      render();
    });
    root.querySelectorAll('[data-action]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (b.dataset.action === 'cancel') {
            editing = '';
            render();
          } else if (b.dataset.action === 'clear') {
            if (
              confirm(
                `Wyczyścić wszystkie pozycje (${state.assignments.length})? Przed zmianą pobiorę kopię JSON.`,
              )
            ) {
              download(
                `kopia-harmonogram-biuro-${iso(new Date())}.json`,
                new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
              );
              state.assignments = [];
              save();
              notice = 'Zapisywanie wyczyszczenia planu…';
              render();
            }
          } else if (b.dataset.action === 'export-json') {
            const blob = new Blob([JSON.stringify({ ...state, assignments: tasks() }, null, 2)], {
              type: 'application/json',
            });
            download(`harmonogram-biuro-${iso(new Date())}.json`, blob);
          } else if (b.dataset.action === 'legacy-import') {
            if (
              !legacy ||
              !edit() ||
              !manage() ||
              !confirm(
                'Przenieść brakujące pozycje i osoby do bazy? Istniejące dane pozostaną bez zmian.',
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
            for (const n of legacy.employees)
              if (typeof n === 'string' && !state.employees.includes(n)) state.employees.push(n);
            save();
            render();
          } else if (b.dataset.action === 'pdf') await exportPdf();
        }),
    );
    root
      .querySelector('[data-action="shared-packing-import"]')
      ?.addEventListener('click', async () => {
        try {
          const snap = await client.request('rpc/mes2_packing_list_snapshot', {
            method: 'POST',
            body: {},
          });
          await importPackingList({ text: async () => JSON.stringify({ docs: snap.shared.docs }) });
        } catch (e) {
          notice = 'Nie udało się pobrać dostaw: ' + e.message;
          render();
        }
      });
    if (root.querySelector('#office-packing-import'))
      root.querySelector('#office-packing-import').onchange = (e) => {
        const file = e.target.files?.[0];
        if (file) importPackingList(file);
        e.target.value = '';
      };
    if (root.querySelector('#office-import'))
      root.querySelector('#office-import').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text()),
            src = parsed.data || parsed,
            incoming = (src.assignments || src.tasks || [])
              .map((a) => {
                const rawDate = String(a.date || a.day || ''),
                  date = /^\d{2}\.\d{2}\.\d{4}$/.test(rawDate)
                    ? `${rawDate.slice(6)}-${rawDate.slice(3, 5)}-${rawDate.slice(0, 2)}`
                    : rawDate;
                return {
                  id: String(a.id || a.uid || uid()),
                  date,
                  time: String(a.time || a.hour || ''),
                  isFlex: Boolean(a.isFlex || a.flex || (!a.time && !a.hour)),
                  employee: String(a.employee || a.person || a.company || a.worker || ''),
                  task: String(a.task || a.name || a.description || ''),
                  order: String(a.order || a.orderNo || a.idNumber || ''),
                  notes: String(a.notes || a.comment || ''),
                  completed: Boolean(a.completed || a.done),
                };
              })
              .filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(a.date) && a.employee && a.task);
          const ids = new Set(state.assignments.map((a) => a.id));
          download(
            `kopia-przed-importem-${iso(new Date())}.json`,
            new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
          );
          incoming.forEach((a) => {
            if (!ids.has(a.id)) state.assignments.push(a);
          });
          state.employees = [
            ...new Set([
              ...state.employees,
              ...(src.employees || src.people || [])
                .map((x) => (typeof x === 'string' ? x : x.name || x.display_name || ''))
                .filter(Boolean),
              ...incoming.map((a) => a.employee),
            ]),
          ];
          save();
          notice = `Import zakończony: dodano ${incoming.filter((a) => !ids.has(a.id)).length} pozycji; pobrano kopię przed importem.`;
          render();
        } catch (err) {
          notice = `Import nie powiódł się: ${err.message}`;
          render();
        } finally {
          e.target.value = '';
        }
      };
  }
  async function importPackingList(file) {
    let archive;
    try {
      archive = JSON.parse(await file.text());
      if (!Array.isArray(archive.docs)) throw Error();
    } catch {
      notice = 'Nieprawidłowy plik archiwum Packing List.';
      return render();
    }
    const docs = Array.isArray(archive.docs) ? archive.docs : [],
      latest = new Date();
    latest.setDate(latest.getDate() - 7);
    const min = iso(latest),
      candidates = docs.filter(
        (d) => /^\d{4}-\d{2}-\d{2}$/.test(d.planned_delivery || '') && d.status !== 'anulowany',
      ),
      add = [],
      update = [];
    for (const d of candidates) {
      const ship = d.ship_status || 'nie nadana',
        existing = state.assignments.find((a) => a.order === d.number);
      if (!existing && d.planned_delivery >= min && ship !== 'dostarczona') add.push(d);
      else if (existing) {
        const note = [
          `Packing List: ${d.number}`,
          d.recipient && `Odbiorca: ${d.recipient}`,
          d.delivery_place && `Miejsce dostawy: ${d.delivery_place}`,
          d.carrier && `Przewoźnik: ${d.carrier}`,
          d.waybill && `Nr listu przewozowego: ${d.waybill}`,
          `Status przesyłki: ${ship}`,
        ]
          .filter(Boolean)
          .join('\n');
        if (existing.notes !== note || (ship === 'dostarczona' && !existing.completed))
          update.push({ existing, note, done: ship === 'dostarczona' });
      }
    }
    if (!add.length && !update.length) {
      notice = docs.length
        ? 'Brak nowych dostaw ani zmian w archiwum Packing List.'
        : 'Archiwum Packing List nie zawiera zapisanych dokumentów.';
      return render();
    }
    if (
      !confirm(
        `Archiwum Packing List: ${add.length} nowych dostaw, ${update.length} aktualizacji. Dodać i odświeżyć statusy?`,
      )
    )
      return;
    if (!state.employees.includes('Dostawy PL')) state.employees.push('Dostawy PL');
    add.forEach((d) =>
      state.assignments.push({
        id: uid(),
        date: d.planned_delivery,
        time: '',
        isFlex: true,
        completed: false,
        employee: 'Dostawy PL',
        task: `Dostawa: ${d.recipient || d.number}${d.delivery_place ? ` – ${d.delivery_place}` : ''}`,
        order: d.number,
        notes: [
          `Packing List: ${d.number}`,
          d.recipient && `Odbiorca: ${d.recipient}`,
          d.delivery_place && `Miejsce dostawy: ${d.delivery_place}`,
          d.carrier && `Przewoźnik: ${d.carrier}`,
          d.waybill && `Nr listu przewozowego: ${d.waybill}`,
          `Status przesyłki: ${d.ship_status || 'nie nadana'}`,
        ]
          .filter(Boolean)
          .join('\n'),
      }),
    );
    update.forEach((x) => {
      x.existing.notes = x.note;
      if (x.done) x.existing.completed = true;
    });
    save();
    notice = `Z Packing List dodano ${add.length} dostaw i zaktualizowano ${update.length} pozycji.`;
    render();
  }
  async function exportPdf() {
    const ds = displayDays(),
      items = visible();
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
        let binary = '';
        for (const b of new Uint8Array(await r.arrayBuffer())) binary += String.fromCharCode(b);
        pdf.addFileToVFS('OfficeFont.ttf', btoa(binary));
        pdf.addFont('OfficeFont.ttf', 'Office', 'normal');
        pdf.addFont('OfficeFont.ttf', 'Office', 'bold');
        font = 'Office';
      }
    } catch {
      warnOptional('dostawy: opcjonalna operacja nie powiodła się.');
    }
    const pageW = 297,
      left = 17.6,
      right = 17.6,
      total = pageW - left - right,
      dayW = 39,
      timeW = 20,
      personW = 42,
      taskW = 75,
      orderW = 34,
      notesW = total - dayW - timeW - personW - taskW - orderW,
      footerY = 200;
    let page = 0,
      y = 0;
    const set = (size, bold = false, color = [20, 38, 61]) => {
      pdf.setFont(font, bold ? 'bold' : 'normal');
      pdf.setFontSize(size);
      pdf.setTextColor(...color);
    };
    const head = () => {
      page++;
      pdf.setFillColor(18, 59, 105);
      pdf.rect(left, 10, total, 29, 'F');
      set(8, true, [207, 221, 238]);
      pdf.text('KALKULATOR PRODUKCJI', left + 6, 17);
      set(18, true, [255, 255, 255]);
      pdf.text('HARMONOGRAM - BIURO', left + 6, 27);
      set(9, true, [255, 255, 255]);
      pdf.text('ZADANIA I DOSTAWY', pageW - right - 48, 22);
      pdf.setFillColor(240, 245, 250);
      pdf.rect(left, 43, total, 17, 'F');
      set(7, true, [97, 115, 137]);
      pdf.text('OKRES', left + 5, 49);
      set(10, true);
      pdf.text(
        `${ds.length ? label(ds[0]) : '—'}${ds.length > 1 ? ` - ${label(ds.at(-1))}` : ''}`,
        left + 5,
        56,
      );
      return 66;
    };
    const widths = [dayW, timeW, personW, taskW, orderW, notesW],
      heads = [
        'DZIEŃ',
        'GODZ.',
        'OSOBA / FIRMA',
        'ZADANIE / DOSTAWA',
        'NR ZLECENIA / ID',
        'UWAGI / STATUS',
      ];
    const tableHeader = () => {
      let x = left;
      pdf.setFillColor(18, 59, 105);
      pdf.rect(left, y, total, 9, 'F');
      set(7, true, [255, 255, 255]);
      heads.forEach((h, i) => {
        pdf.text(h, x + 2, y + 5.8);
        x += widths[i];
      });
      y += 9;
    };
    const foot = () => {
      pdf.setDrawColor(198, 213, 229);
      pdf.line(left, footerY, left + total, footerY);
      set(6.7, false, [97, 115, 137]);
      pdf.text('Harmonogram - Biuro / Raport zadań i dostaw', left, footerY + 4);
      pdf.text(`Strona ${page}`, pageW - right, footerY + 4, { align: 'right' });
    };
    y = head();
    tableHeader();
    for (let i = 0; i < ds.length; i++) {
      const d = ds[i],
        row = items
          .filter((a) => a.date === d)
          .sort(
            (a, b) =>
              (a.isFlex ? 1 : 0) - (b.isFlex ? 1 : 0) || (a.time || '').localeCompare(b.time || ''),
          );
      const cells = row.length
        ? row.map((a) => [
            `${weekdays[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]}\n${label(d)}`,
            a.isFlex ? 'FLEX' : a.time || '—',
            displayEmployeeName(a.employee),
            a.task,
            a.order || '—',
            `${a.notes || ''}${a.completed ? (a.notes ? '\n' : '') + 'WYKONANE' : 'W TOKU'}`,
          ])
        : [
            [
              `${weekdays[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]}\n${label(d)}`,
              '—',
              '—',
              'Brak zaplanowanych pozycji',
              '—',
              '—',
            ],
          ];
      for (let ri = 0; ri < cells.length; ri++) {
        const rowCells = cells[ri],
          wrapped = rowCells.map((v, ci) => pdf.splitTextToSize(String(v), widths[ci] - 4)),
          height = Math.max(
            15,
            ...wrapped.map((lines, ci) => lines.length * (ci === 3 ? 4 : 3.5) + 7),
          );
        if (y + height > footerY - 6) {
          foot();
          pdf.addPage();
          y = head();
          tableHeader();
        }
        let x = left;
        for (let ci = 0; ci < rowCells.length; ci++) {
          pdf.setFillColor(
            ci === 0 ? 225 : (i + ri) % 2 ? 249 : 255,
            ci === 0 ? 238 : (i + ri) % 2 ? 251 : 255,
            ci === 0 ? 250 : (i + ri) % 2 ? 253 : 255,
          );
          pdf.rect(x, y, widths[ci], height, 'F');
          pdf.setDrawColor(202, 216, 231);
          pdf.setLineWidth(0.25);
          pdf.rect(x, y, widths[ci], height, 'S');
          set(ci === 3 ? 8 : 7.3, ci === 0 || ci === 2 || ci === 3);
          pdf.text(wrapped[ci], x + 2, y + 6);
          x += widths[ci];
        }
        y += height;
      }
    }
    foot();
    pdf.save(`harmonogram_biuro_${scope}_${ds[0] || week}.pdf`);
    notice = 'Pobrano tabelaryczny PDF Harmonogramu - Biuro.';
    render();
  }
  function download(name, blob) {
    const a = document.createElement('a'),
      url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }
  try {
    await load();
    if (!current()) return;
    render();
    const timer = setInterval(async () => {
      if (!current()) {
        clearInterval(timer);
        root.removeEventListener('input', markDirty);
        return;
      }
      if (saving || dirty || editing || root.contains(document.activeElement)) return;
      try {
        const result = await client.request('rpc/mes2_office_snapshot', {
          method: 'POST',
          body: {},
        });
        refreshRecovered(root);
        if (
          result.updated_at !== version &&
          !saving &&
          !dirty &&
          !root.contains(document.activeElement)
        ) {
          apply(result);
          render();
        }
      } catch {
        refreshFailed(root, 'Harmonogram - Biuro');
      }
    }, 30000);
    const markDirty = (e) => {
      if (current() && e.target.closest('#office-form,#office-person-new')) dirty = true;
    };
    root.addEventListener('input', markDirty);
  } catch (err) {
    if (current()) {
      root.innerHTML = `${moduleHeading('Harmonogram - Biuro', null, 'Zadania i dostawy', 'PLANOWANIE · OBSZAR BIUROWY')}<section class="panel" role="alert">Nie udało się pobrać harmonogramu: ${esc(err.message)} <button class="button" id="office-retry">Spróbuj ponownie</button></section>`;
      bindModuleLogout(root);
      root.querySelector('#office-retry').onclick = () => mountDostawy(root);
    }
  }
}
