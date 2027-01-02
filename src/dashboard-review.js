import { taskTiming } from './task-dates.js?v=mes2-60';
import { scopedTasks } from './task-scope.js?v=mes2-60';
import { modules } from './modules.js?v=mes2-60';
import { sharedSession } from './shared-session.js?v=mes2-60';

const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

const dateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const rpc = (name) => sharedSession.client.request(`rpc/${name}`, { method: 'POST', body: {} });

function itemState({ checked = false, count = 0, message = '' } = {}) {
  if (!checked) return { kind: 'unknown', label: 'Brak podsumowania', detail: message };
  if (count > 0) return { kind: 'action', label: 'Do sprawdzenia', detail: message };
  return {
    kind: 'clear',
    label: 'Bez zaległości',
    detail: message || 'Brak spraw wymagających działania.',
  };
}

function assignmentSummary(snapshot, today) {
  const assignments = Array.isArray(snapshot?.payload?.assignments)
    ? scopedTasks(snapshot.payload.assignments, sharedSession.member, snapshot.task_alias)
    : null;
  if (!assignments) return itemState({ message: 'Nie udało się odczytać zadań.' });
  const counts = { overdue: 0, undated: 0, today: 0 };
  for (const task of assignments) {
    const timing = taskTiming(task, today);
    if (timing) counts[timing]++;
  }
  const { overdue, undated, today: todayCount } = counts;
  const parts = [];
  if (overdue)
    parts.push(
      `${overdue} ${overdue === 1 ? 'zadanie po terminie' : overdue < 5 ? 'zadania po terminie' : 'zadań po terminie'}`,
    );
  if (undated) parts.push(`${undated} bez terminu`);
  if (todayCount)
    parts.push(
      `${todayCount} ${todayCount === 1 ? 'zadanie na dziś' : todayCount < 5 ? 'zadania na dziś' : 'zadań na dziś'}`,
    );
  return itemState({
    checked: true,
    count: overdue + undated + todayCount,
    message: parts.join(' · ') || 'Brak zaległych zadań i zadań na dziś.',
  });
}

function productionSummaries(snapshot) {
  const orders = Array.isArray(snapshot?.orders) ? snapshot.orders : null;
  if (!orders) return new Map();
  const open = orders.filter((order) => !order.closed && !order.deleted_at);
  const wipPacking = open.reduce(
    (sum, order) =>
      sum + Math.max(0, Number(order.roll) - Number(order.packed) - Number(order.shortage)),
    0,
  );
  const wipGlue = open.reduce(
    (sum, order) => sum + Math.max(0, Number(order.packed) - Number(order.glued)),
    0,
  );
  const number = (value) => Math.round(value).toLocaleString('pl-PL');
  const info = (message) => ({ kind: 'info', label: 'Stan procesu', detail: message });
  return new Map([
    ['bobina', info(`${open.length} otwartych zleceń.`)],
    ['pakowanie', info(`${number(wipPacking)} szt. WIP oczekuje na pakowanie.`)],
    ['klejenie', info(`${number(wipGlue)} szt. WIP oczekuje na klejenie.`)],
    ['hala', info(`${open.length} otwartych zleceń · ${number(wipPacking + wipGlue)} szt. WIP.`)],
  ]);
}

function cardTodaySummary(snapshot, today) {
  const entries = Array.isArray(snapshot?.entries) ? snapshot.entries : null;
  if (!entries) return itemState({ message: 'Nie udało się odczytać Karty pracy.' });
  const count = entries.filter(
    (entry) => String(entry.date || entry.day || '').slice(0, 10) === today,
  ).length;
  return { kind: 'info', label: 'Dane odczytane', detail: `${count} wpisów dodanych dzisiaj.` };
}

function atmTodaySummary(snapshot, today) {
  const entries = Array.isArray(snapshot?.entries) ? snapshot.entries : null;
  if (!entries) return itemState({ message: 'Nie udało się odczytać wpisów ATM.' });
  const count = entries.filter(
    (entry) => String(entry.date || entry.day || '').slice(0, 10) === today,
  ).length;
  return { kind: 'info', label: 'Dane odczytane', detail: `${count} wpisów dodanych dzisiaj.` };
}

function portalSummary(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.projects) || !Array.isArray(snapshot.documents))
    return itemState({ message: 'Nie udało się odczytać Panelu Klienta.' });
  const newProjects = snapshot.projects.filter((project) => project.status === 'Nowy').length;
  const drafts = snapshot.documents.filter((document) => !document.published).length;
  const count = newProjects + drafts;
  const parts = [];
  if (newProjects)
    parts.push(
      `${newProjects} ${newProjects === 1 ? 'nowy projekt' : newProjects < 5 ? 'nowe projekty' : 'nowych projektów'}`,
    );
  if (drafts)
    parts.push(
      `${drafts} ${drafts === 1 ? 'szkic dokumentu' : drafts < 5 ? 'szkice dokumentów' : 'szkiców dokumentów'}`,
    );
  return itemState({
    checked: true,
    count,
    message: parts.join(' · ') || 'Brak nowych projektów i szkiców do publikacji.',
  });
}

function packingListSummary(snapshot) {
  const docs = Array.isArray(snapshot?.shared?.docs) ? snapshot.shared.docs : null;
  if (!docs) return itemState({ message: 'Nie udało się odczytać dokumentów Packing List.' });
  const drafts = docs.filter((document) => document.status === 'roboczy').length;
  return itemState({
    checked: true,
    count: drafts,
    message: drafts
      ? `${drafts} ${drafts === 1 ? 'dokument roboczy' : drafts < 5 ? 'dokumenty robocze' : 'dokumentów roboczych'}.`
      : 'Brak dokumentów roboczych.',
  });
}

function buildModuleStates(visible, results, today) {
  const states = new Map(
    visible.map((module) => [
      module.id,
      itemState({
        message: 'Ten moduł nie udostępnia jeszcze wspólnego podsumowania na pulpicie.',
      }),
    ]),
  );

  const production = results.get('production');
  if (production?.status === 'fulfilled') {
    for (const [id, state] of productionSummaries(production.value))
      if (states.has(id)) states.set(id, state);
  }

  const plan = results.get('plan');
  if (states.has('harmonogram'))
    states.set(
      'harmonogram',
      plan?.status === 'fulfilled'
        ? assignmentSummary(plan.value, today)
        : itemState({ message: 'Nie udało się odczytać planu produkcji.' }),
    );

  const office = results.get('office');
  if (states.has('dostawy'))
    states.set(
      'dostawy',
      office?.status === 'fulfilled'
        ? assignmentSummary(office.value, today)
        : itemState({ message: 'Nie udało się odczytać zadań biurowych.' }),
    );

  const card = results.get('card');
  if (states.has('karta'))
    states.set(
      'karta',
      card?.status === 'fulfilled'
        ? cardTodaySummary(card.value, today)
        : itemState({ message: 'Nie udało się odczytać Karty pracy.' }),
    );

  const atm = results.get('atm');
  if (states.has('atm'))
    states.set(
      'atm',
      atm?.status === 'fulfilled'
        ? atmTodaySummary(atm.value, today)
        : itemState({ message: 'Nie udało się odczytać ATM.' }),
    );

  const portal = results.get('portal');
  if (states.has('client-portal'))
    states.set(
      'client-portal',
      portal?.status === 'fulfilled'
        ? portalSummary(portal.value)
        : itemState({ message: 'Nie udało się odczytać Panelu Klienta.' }),
    );

  const packing = results.get('packing');
  if (states.has('packing-list'))
    states.set(
      'packing-list',
      packing?.status === 'fulfilled'
        ? packingListSummary(packing.value)
        : itemState({ message: 'Nie udało się odczytać Packing List.' }),
    );

  if (states.has('magazyn'))
    states.set(
      'magazyn',
      itemState({
        message: 'Podgląd importu jest lokalny; wspólny zapis i historia importów są w budowie.',
      }),
    );
  return states;
}

export async function mountDashboardReview(root, visibleModules, productionPromise = null) {
  const visible = modules.filter((module) => visibleModules.some((item) => item.id === module.id));
  const modern = root.getRootNode() instanceof ShadowRoot;
  root.innerHTML = modern
    ? `
    <section class="dashboard-review" aria-labelledby="dashboard-review-title">
      <header class="dashboard-review-head">
        <div class="dashboard-review-heading"><span class="dashboard-review-kicker">DO SPRAWDZENIA</span>
        <h2 class="dashboard-review-title" id="dashboard-review-title">Do sprawdzenia dziś</h2></div>
        <span class="dashboard-review-refresh" data-review-updated role="status">Sprawdzam moduły…</span>
      </header>
      <div class="dashboard-review-urgent" data-review-urgent aria-live="polite"><div class="dashboard-review-loading" role="status">Wczytuję podsumowanie…</div></div>
      <details class="dashboard-review-all">
        <summary>Stan kluczowych modułów · ${Math.min(8, visible.length)} pozycji</summary>
        <div class="dashboard-review-list" data-review-list></div>
      </details>
    </section>`
    : `
    <details class="dashboard-review" aria-labelledby="dashboard-review-title">
      <summary class="dashboard-review-head">
        <span class="dashboard-review-heading"><span class="eyebrow">PRZEGLĄD · ${Math.min(8, visible.length)} KLUCZOWYCH MODUŁÓW</span>
        <span class="dashboard-review-title" id="dashboard-review-title">Do sprawdzenia dzisiaj</span></span>
        <span class="dashboard-review-summary-meta">
          <span class="dashboard-review-count" data-review-count>Sprawdzam…</span>
          <span class="dashboard-review-refresh" data-review-updated role="status">Sprawdzam moduły…</span>
        </span>
      </summary>
      <div class="dashboard-review-content">
        <p class="dashboard-review-description">Najpilniejsze sprawy są na górze; poniżej osiem kluczowych obszarów.</p>
        <div class="dashboard-review-urgent" data-review-urgent aria-live="polite"></div>
        <details class="dashboard-review-all">
          <summary>Stan najważniejszych modułów · ${Math.min(8, visible.length)} pozycji</summary>
          <div class="dashboard-review-list" data-review-list></div>
        </details>
      </div>
    </details>`;

  const urgent = root.querySelector('[data-review-urgent]');
  const list = root.querySelector('[data-review-list]');
  const updated = root.querySelector('[data-review-updated]');
  const today = dateKey();
  const accessible = new Set(visible.map((module) => module.id));
  const requests = new Map();
  if (['bobina', 'pakowanie', 'klejenie', 'hala'].some((id) => accessible.has(id)))
    requests.set('production', productionPromise || rpc('mes2_hall_snapshot'));
  if (accessible.has('harmonogram')) requests.set('plan', rpc('mes2_schedule_snapshot'));
  if (accessible.has('dostawy')) requests.set('office', rpc('mes2_office_snapshot'));
  if (accessible.has('karta')) requests.set('card', rpc('mes2_card_snapshot'));
  if (accessible.has('atm')) requests.set('atm', rpc('mes2_atm_snapshot'));
  if (accessible.has('packing-list')) requests.set('packing', rpc('mes2_packing_list_snapshot'));
  if (accessible.has('client-portal'))
    requests.set('portal', rpc('mes2_client_portal_admin_snapshot'));

  const entries = [...requests.entries()];
  const settled = await Promise.allSettled(entries.map(([, request]) => request));
  if (!root.isConnected) return;
  const results = new Map(entries.map(([name], index) => [name, settled[index]]));
  const states = buildModuleStates(visible, results, today);
  const actionable = visible.filter((module) => states.get(module.id)?.kind === 'action');
  const keyOrder = [
    'bobina',
    'pakowanie',
    'klejenie',
    'hala',
    'magazyn',
    'harmonogram',
    'dostawy',
    'packing-list',
  ];
  const label = (module) => (module.id === 'dostawy' ? 'Harmonogram - Biuro' : module.name);
  const row = (module) => {
    const state = states.get(module.id);
    const action =
      state.kind === 'action'
        ? `<span class="dashboard-review-open">Otwórz ${escapeHtml(label(module))} <span aria-hidden="true">→</span></span>`
        : `<span class="dashboard-review-badge">${escapeHtml(state.label)}</span>`;
    return `<a class="dashboard-review-row ${state.kind}" href="#/modul/${escapeHtml(module.id)}">
      <span class="dashboard-review-name">${escapeHtml(label(module))}</span>
      <span class="dashboard-review-detail">${escapeHtml(state.detail)}</span>
      ${action}
    </a>`;
  };
  if (modern) {
    for (const id of ['harmonogram', 'dostawy']) {
      const badge = root.getRootNode().querySelector('a[href="#/modul/' + id + '"] .due');
      if (badge && states.get(id)?.kind === 'action') {
        badge.hidden = false;
        badge.textContent = '◷ ' + states.get(id).detail;
      }
    }
  } else {
    const review = root.querySelector('.dashboard-review');
    review.open = actionable.length > 0;
    root.querySelector('[data-review-count]').textContent = actionable.length
      ? 'Wymaga działania · ' + actionable.length
      : 'Brak pilnych spraw';
  }
  if (actionable.length) {
    urgent.innerHTML = `${modern ? '' : '<div class="dashboard-review-kicker">WYMAGA DZIAŁANIA · ' + actionable.length + '</div>'}${actionable
      .slice(0, 2)
      .map(row)
      .join(
        '',
      )}${actionable.length > 2 ? `<details class="dashboard-review-more"><summary>Pokaż jeszcze ${actionable.length - 2} ${actionable.length - 2 === 1 ? 'sprawę' : 'sprawy'}</summary>${actionable.slice(2).map(row).join('')}</details>` : ''}`;
  } else {
    urgent.innerHTML =
      '<div class="dashboard-review-empty"><span class="dashboard-review-clear-icon" aria-hidden="true">✓</span><span><strong>Nie znaleziono pilnych spraw</strong><small>Dotyczy modułów z dostępnym podsumowaniem.</small></span></div>';
  }
  const visibleById = new Map(visible.map((module) => [module.id, module]));
  const selected = [
    ...actionable,
    ...keyOrder.map((id) => visibleById.get(id)).filter(Boolean),
    ...visible,
  ].filter((module, index, all) => all.findIndex((item) => item.id === module.id) === index);
  list.innerHTML = selected.slice(0, 8).map(row).join('');
  updated.textContent = `Sprawdzono ${new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}`;
}
