import { taskSwitch } from './task-scope.js?v=mes2-59';
import { mountModern } from './modern.js?v=mes2-59';
let modern = false;
try {
  modern = localStorage.getItem('mes2-skin') === 'modern';
} catch {}
const selector = document.querySelector('.skin-switch');
function syncSkin() {
  for (const button of selector.children)
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.skinChoice === (modern ? 'modern' : 'classic')),
    );
}
syncSkin();
selector.onclick = (event) => {
  const choice = event.target.dataset.skinChoice;
  if (!choice || modern === (choice === 'modern')) return;
  modern = choice === 'modern';
  try {
    localStorage.setItem('mes2-skin', choice);
  } catch {}
  syncSkin();
  render();
};
import { bindLoginAccounts } from './login-accounts.js?v=mes2-59';
import { mountTool } from './tool-modules.js?v=mes2-59';
import { installProductionResponsive } from './production-responsive.js?v=mes2-59';
import { installInbox } from './parity-tools.js?v=mes2-59';
import { installPushSettings } from './push-settings.js?v=mes2-59';
import { installReleaseNotice } from './releases.js?v=mes2-59';
import { installChannelVersion } from './channel-version.js?v=mes2-59';
import { sharedSession } from './shared-session.js?v=mes2-59';
import { modules } from './modules.js?v=mes2-59';
import { mountWorkspace } from './workspace-modules.js?v=mes2-59';
import { mountInventory } from './inventory.js?v=mes2-59';
import { mountDashboardReview } from './dashboard-review.js?v=mes2-59';

import { mountOnlineBobina } from './bobina-online.js?v=mes2-59';
import { mountGlobalAdmin } from './admin-online.js?v=mes2-59';
import { mountPakowanie } from './pakowanie.js?v=mes2-59';
import { mountKlejenie } from './klejenie.js?v=mes2-59';
import { mountKarta } from './karta.js?v=mes2-59';
import { mountAtm } from './atm.js?v=mes2-59';
import { mountPackingList } from './packing-list.js?v=mes2-59';
import { mountHarmonogram } from './harmonogram.js?v=mes2-59';
import { mountDostawy } from './dostawy.js?v=mes2-59';
import { mountZamowienia } from './zamowienia.js?v=mes2-59';
import { mountTds } from './tds.js?v=mes2-59';
import { mountPpwr } from './ppwr.js?v=mes2-59';
import { mountHala } from './hala.js?v=mes2-59';
import { displayEmployeeName } from './member-label.js?v=mes2-59';
import { mountClientPortalAdmin } from './client-portal-admin.js?v=mes2-59';

const content = document.querySelector('#content');
installChannelVersion();
installProductionResponsive(content);
const navigation = document.querySelector('#navigation');
const menuToggle = document.querySelector('#menuToggle');
const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
const moduleName = (m) => (m.id === 'dostawy' ? 'Harmonogram - Biuro' : m.name);
const iconPaths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/><path d="M8 21h8"/>',
  bobina:
    '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5v5M20.5 12h-5M12 20.5v-5M3.5 12h5"/>',
  pakowanie: '<path d="m3 7 9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10M7 5l9 4"/>',
  klejenie: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM12 13v8M8 21h8M5 4h14M5 7v2a7 7 0 0 0 14 0V7"/>',
  hala: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8h2v2H8zM14 8h2v2h-2zM8 14h2v2H8zM14 14h2v2h-2z"/>',
  magazyn: '<path d="m3 7 9-4 9 4v11l-9 4-9-4zM3 7l9 4 9-4M12 11v11M7.5 5l9 4"/>',
  karta: '<path d="M7 3h8l5 5v13H7zM15 3v5h5M10 13h7M10 17h7"/><path d="M4 6v15"/>',
  atm: '<path d="m5 5 14 14M19 5 5 19M3 9l6-6M15 21l6-6M3 15l6 6M15 3l6 6"/>',
  harmonogram:
    '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M7 2v4M17 2v4M3 9h18M7 13h3M7 17h3M14 13h3"/>',
  dostawy: '<path d="M4 7h15M15 3l4 4-4 4M20 17H5M9 13l-4 4 4 4"/>',
  'packing-list':
    '<path d="M6 3h12l3 3v15H6zM18 3v4h3M9 11h8M9 15h8M9 19h5"/><path d="m3 7 2 2-2 2"/>',
  zamowienia: '<path d="M4 3h16v18H4zM8 7h8M8 11h8M8 15h5"/><path d="M16 17h4M18 15v4"/>',
  tds: '<path d="M5 3h14v18H5zM8 7h8M8 11h8M8 15h5"/><path d="m15 17 2 2 4-5"/>',
  ppwr: '<path d="M4 5h16M6 5v15h12V5M9 9h6M9 13h6M9 17h4"/><path d="m16 3 2 2"/>',
  'client-portal':
    '<circle cx="12" cy="8" r="3"/><path d="M5 20a7 7 0 0 1 14 0M3 4h3M18 4h3M4 3v3M20 3v3"/>',
  'e-order': '<path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h8"/><path d="m3 12 2 2 3-4"/>',
  'box-paleta': '<path d="m3 7 9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"/><path d="M7 5l9 4"/>',
  'calc-swm':
    '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h2M14 11h2M8 15h2M14 15h2M8 19h2M14 19h2"/>',
  zapotrzebowanie: '<path d="M4 4h16v16H4zM8 8h8M8 12h3M8 16h8"/><path d="m14 11 2 2 4-5"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a7 7 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a7 7 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a7 7 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a7 7 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8z"/>',
};
const dashboardIcon = (id) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[id] || iconPaths.karta}</svg>`;
const navLink = (href, icon, label, active) =>
  `<a class="nav-link ${active ? 'active' : ''}" href="${href}"${active ? ' aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${dashboardIcon(icon)}</span><span class="nav-link-label">${escapeHtml(label)}</span></a>`;
function moduleAllowed(id) {
  return (
    !!sharedSession.member &&
    (id === 'magazyn' || sharedSession.permissions.has('module.' + id + '.access'))
  );
}
function renderNav(route) {
  const role = sharedSession.member?.role,
    visible = modules.filter((m) => moduleAllowed(m.id, role));
  navigation.innerHTML =
    '<label class="nav-search"><span class="sr-only">Szukaj modułu</span><input type="search" data-nav-search placeholder="Szukaj modułu…" autocomplete="off"></label><p class="nav-search-empty" data-nav-search-empty role="status" hidden>Nie znaleziono pasujących modułów.</p>' +
    navLink('#/', 'home', 'Panel główny', route === '') +
    visible
      .map((m) => navLink(`#/modul/${m.id}`, m.id, moduleName(m), route === `modul/${m.id}`))
      .join('') +
    (role === 'admin'
      ? '<div class="nav-title nav-admin">ZARZĄDZANIE</div>' +
        navLink('#/administracja', 'settings', 'Administracja', route === 'administracja')
      : '');
  if (modern && !route) {
    const headers = ['ZARZĄDZANIE', 'DOKUMENTY', 'NARZĘDZIA'];
    const groups = [
      'magazyn karta atm harmonogram dostawy',
      'packing-list zamowienia tds ppwr client-portal e-order',
      'box-paleta calc-swm zapotrzebowanie',
    ];
    groups.forEach((ids, i) => {
      const first = ids
        .split(' ')
        .map((id) => navigation.querySelector('a[href="#/modul/' + id + '"]'))
        .find(Boolean);
      if (first) {
        const h = document.createElement('div');
        h.className = 'nav-title';
        h.textContent = headers[i];
        first.before(h);
      }
    });
    const admin = navigation.querySelector('.nav-admin');
    if (admin) admin.textContent = 'BIURO';
  }
  const search = navigation.querySelector('[data-nav-search]');
  search.value = navSearchValue;
  filterNavigation(search.value);
}
let navSearchValue = '';
function filterNavigation(query) {
  const normalized = query.trim().toLocaleLowerCase('pl-PL');
  let matches = 0;
  navigation.querySelectorAll('.nav-link').forEach((link) => {
    const match =
      !normalized ||
      link
        .querySelector('.nav-link-label')
        ?.textContent.toLocaleLowerCase('pl-PL')
        .includes(normalized);
    link.hidden = !match;
    if (match) matches++;
  });
  const empty = navigation.querySelector('[data-nav-search-empty]');
  if (empty) empty.hidden = !normalized || matches > 0;
  const adminTitle = navigation.querySelector('.nav-admin');
  if (adminTitle)
    adminTitle.hidden = navigation.querySelector('a[href="#/administracja"]')?.hidden || false;
}
navigation.addEventListener('input', (event) => {
  if (!event.target.matches('[data-nav-search]')) return;
  navSearchValue = event.target.value;
  filterNavigation(navSearchValue);
});
function renderHome() {
  const visible = modules.filter((m) => moduleAllowed(m.id)),
    role = sharedSession.member?.role,
    name = displayEmployeeName(sharedSession.member?.email || ''),
    byId = new Map(visible.map((m) => [m.id, m])),
    processModules = ['bobina', 'pakowanie', 'klejenie'].map((id) => byId.get(id)).filter(Boolean),
    primaryProcessIds = new Set(['bobina', 'pakowanie', 'klejenie', 'hala']),
    primaryIds = new Set([
      'bobina',
      'pakowanie',
      'klejenie',
      'hala',
      'harmonogram',
      'dostawy',
      'magazyn',
    ]),
    secondary = visible.filter((m) => !primaryIds.has(m.id)),
    groups = [...new Set(secondary.map((m) => m.group))];
  const moduleCard = (m) =>
    `<a class="home-work" href="#/modul/${m.id}"><span class="home-work-icon">${dashboardIcon(m.id)}</span><span class="home-work-copy"><strong>${escapeHtml(moduleName(m))}</strong><small>${escapeHtml(m.description)}</small></span><span class="home-work-arrow" aria-hidden="true">→</span></a>`;
  const stage = (module, index, metric, label) =>
    `<a class="home-stage" href="#/modul/${module.id}"><span class="home-stage-index">0${index}</span><span class="home-stage-copy"><strong>${escapeHtml(module.name)}</strong><small>${label}</small></span><span class="home-stage-value" data-${metric}>—</span></a>`;
  const home = modern ? mountModern(content, byId, name) : content;
  if (!modern)
    content.innerHTML = `<div class="home-dashboard" ><section class="home-overview" aria-label="Pulpit produkcji"><div class="home-overview-lead"><div class="home-overview-meta"><span class="home-overview-kicker">EMBURN MES · CENTRUM PRACY</span><span class="home-environment"><span class="dot" aria-hidden="true"></span>Środowisko firmowe · Aktywne</span></div><h1>Dzień dobry, ${escapeHtml(name || (role === 'admin' ? 'Administrator' : role === 'owner' ? 'Właściciel' : ''))}</h1><p>Produkcja, planowanie i dokumenty w jednym miejscu.</p><div class="home-overview-actions">${byId.has('hala') ? '<a class="home-overview-primary" href="#/modul/hala">Otwórz Halę <span aria-hidden="true">→</span></a>' : ''}${byId.has('harmonogram') ? '<a class="home-overview-secondary" href="#/modul/harmonogram">Plan produkcji</a>' : ''}</div></div>${
      processModules.length
        ? `<section class="home-flow" aria-labelledby="home-flow-title"><div class="home-flow-heading"><div><span class="home-flow-kicker">PRODUKCJA NA ŻYWO</span><h2 id="home-flow-title">Przepływ zleceń</h2><p>Stan zleceń i półproduktów między etapami.</p></div></div><div class="home-stage-flow" data-home-live role="status" aria-live="polite">${processModules
            .map((module) => {
              const specs = {
                bobina: ['flow-open', 'zleceń otwartych'],
                pakowanie: ['flow-packing', 'szt. WIP do pakowania'],
                klejenie: ['flow-glue', 'szt. WIP do klejenia'],
              }[module.id];
              const step = { bobina: 1, pakowanie: 2, klejenie: 3 }[module.id];
              return stage(module, step, specs[0], specs[1]);
            })
            .join(
              '',
            )}</div><div class="home-flow-footer">Etap 1 <span aria-hidden="true">→</span> Etap 2 <span aria-hidden="true">→</span> Etap 3${byId.has('hala') ? '<a href="#/modul/hala">Szczegóły w Hali <span aria-hidden="true">→</span></a>' : ''}</div><p class="home-flow-error" data-home-error hidden></p></section>`
        : ''
    }</section><div data-dashboard-review></div>${
      byId.has('harmonogram') || byId.has('dostawy') || byId.has('magazyn')
        ? `<section class="home-section"><div class="home-section-heading"><div><h2>Planowanie i magazyn</h2><p>Skróty do planu, zadań biurowych i stanów.</p></div></div><div class="home-work-grid">${[
            'harmonogram',
            'dostawy',
            'magazyn',
          ]
            .map((id) => byId.get(id))
            .filter(Boolean)
            .map(moduleCard)
            .join('')}</div></section>`
        : ''
    }${groups
      .map(
        (group) =>
          `<section class="home-section"><div class="home-section-heading"><div><h2>${escapeHtml(group)}</h2></div></div><div class="home-work-grid home-work-grid-secondary">${secondary
            .filter((m) => m.group === group)
            .map((m) => moduleCard(m))
            .join('')}</div></section>`,
      )
      .join('')}<div class="home-module-count">Dostępne moduły: ${visible.length}</div></div>`;
  if (byId.has('harmonogram') || byId.has('dostawy'))
    taskSwitch(content, sharedSession.member, renderHome);
  const live = home.querySelector('[data-home-live]');
  const productionPromise = ['bobina', 'pakowanie', 'klejenie', 'hala'].some((id) => byId.has(id))
    ? sharedSession.client.request('rpc/mes2_hall_snapshot', { method: 'POST', body: {} })
    : null;
  void mountDashboardReview(
    home.querySelector('[data-dashboard-review]'),
    visible,
    productionPromise,
  );
  if (productionPromise) {
    void productionPromise
      .then((snapshot) => {
        if (!live?.isConnected) return;
        const orders = Array.isArray(snapshot.orders) ? snapshot.orders : [],
          open = orders.filter((order) => !order.closed && !order.deleted_at),
          wip1 = open.reduce(
            (total, order) =>
              total +
              Math.max(0, Number(order.roll) - Number(order.packed) - Number(order.shortage)),
            0,
          ),
          wip2 = open.reduce(
            (total, order) => total + Math.max(0, Number(order.packed) - Number(order.glued)),
            0,
          ),
          number = (value) => Math.round(value).toLocaleString('pl-PL');
        home
          .querySelector('[data-flow-packed]')
          ?.replaceChildren(number(open.reduce((sum, o) => sum + Number(o.packed || 0), 0)));
        const totalWip = wip1 + wip2;
        const packingPercent = totalWip ? Math.round((wip1 / totalWip) * 100) : 0;
        const gluePercent = totalWip ? 100 - packingPercent : 0;
        live.classList.remove('is-error');
        home
          .querySelectorAll('[data-flow-open],[data-stage-flow-open]')
          .forEach((el) => el.replaceChildren(`${number(open.length)}`));
        home
          .querySelectorAll('[data-flow-packing],[data-stage-flow-packing]')
          .forEach((el) => el.replaceChildren(`${number(wip1)}`));
        home
          .querySelectorAll('[data-flow-glue],[data-stage-flow-glue]')
          .forEach((el) => el.replaceChildren(`${number(wip2)}`));
        home
          .querySelector('[data-wip-packing-bar]')
          ?.style.setProperty('width', `${packingPercent}%`);
        home.querySelector('[data-wip-glue-bar]')?.style.setProperty('width', `${gluePercent}%`);
        home.querySelector('[data-wip-packing-percent]')?.replaceChildren(`${packingPercent}%`);
        home.querySelector('[data-wip-glue-percent]')?.replaceChildren(`${gluePercent}%`);
      })
      .catch(() => {
        if (live?.isConnected) {
          live.classList.add('is-error');
          const error = home.querySelector('[data-home-error]');
          if (error) {
            error.hidden = false;
            error.textContent =
              'Nie udało się pobrać stanu produkcji. Otwórz Halę, aby spróbować ponownie.';
          }
        }
      });
  } else {
    const error = home.querySelector('[data-home-error]');
    if (error) {
      error.hidden = false;
      error.textContent = 'Podsumowanie produkcji jest dostępne w module Hala.';
    }
  }
}
function renderModule(module) {
  if (!moduleAllowed(module.id)) {
    const roleName =
      { admin: 'Administrator', owner: 'Właściciel', operator: 'Operator' }[
        sharedSession.member?.role
      ] || '—';
    content.innerHTML = `<section class="panel empty-panel"><div class="eyebrow">DOSTĘP</div><h1>Brak dostępu do modułu</h1><p>Rola ${escapeHtml(roleName)} nie ma dostępu do ${escapeHtml(moduleName(module))}.</p><a class="button" href="#/">Wróć do panelu</a></section>`;
    return;
  }
  if (['e-order', 'box-paleta'].includes(module.id)) {
    void mountTool(module.id, content);
    return;
  }
  if (['calc-swm', 'zapotrzebowanie'].includes(module.id)) {
    content.innerHTML = '<div class="workspace-host"></div>';
    mountWorkspace(module.id, content.firstElementChild);
    return;
  }
  if (module.id === 'magazyn') {
    mountInventory(content);
    return;
  }
  if (module.id === 'harmonogram') {
    mountHarmonogram(content);
    return;
  }
  if (module.id === 'dostawy') {
    mountDostawy(content);
    return;
  }
  if (module.id === 'zamowienia') {
    mountZamowienia(content);
    return;
  }
  if (module.id === 'tds') {
    mountTds(content);
    return;
  }
  if (module.id === 'ppwr') {
    mountPpwr(content);
    return;
  }
  if (module.id === 'client-portal') {
    mountClientPortalAdmin(content);
    return;
  }
  if (module.id === 'hala') {
    mountHala(content);
    return;
  }
  if (module.id === 'packing-list') {
    mountPackingList(content);
    return;
  }
  if (module.id === 'bobina') {
    mountOnlineBobina(content);
    return;
  }
  if (module.id === 'pakowanie') {
    try {
      mountPakowanie(content);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      content.innerHTML = `<section class="panel empty-panel" role="alert"><div class="eyebrow">BŁĄD MODUŁU</div><h1>Nie udało się otworzyć Pakowania</h1><p>${escapeHtml(message)}</p><button class="button" type="button" onclick="location.reload()">Odśwież aplikację</button></section>`;
      console.error('Pakowanie module failed to mount:', error);
    }
    return;
  }
  if (module.id === 'klejenie') {
    try {
      mountKlejenie(content);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      content.innerHTML = `<section class="panel empty-panel" role="alert"><div class="eyebrow">BŁĄD MODUŁU</div><h1>Nie udało się otworzyć Klejenia</h1><p>${escapeHtml(message)}</p><button class="button" type="button" onclick="location.reload()">Odśwież aplikację</button></section>`;
      console.error('Klejenie module failed to mount:', error);
    }
    return;
  }
  if (module.id === 'karta') {
    try {
      mountKarta(content);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      content.innerHTML = `<section class="panel empty-panel" role="alert"><div class="eyebrow">BŁĄD MODUŁU</div><h1>Nie udało się otworzyć Karty pracy</h1><p>${escapeHtml(message)}</p></section>`;
      console.error('Karta pracy module failed to mount:', error);
    }
    return;
  }
  if (module.id === 'atm') {
    try {
      mountAtm(content);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      content.innerHTML = `<section class="panel empty-panel" role="alert"><div class="eyebrow">BŁĄD MODUŁU</div><h1>Nie udało się otworzyć ATM</h1><p>${escapeHtml(message)}</p></section>`;
      console.error('ATM module failed to mount:', error);
    }
    return;
  }
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">${escapeHtml(module.group.toUpperCase())}</div><h1>${escapeHtml(module.name)}</h1><p>${escapeHtml(module.description)}</p></div><span class="pill">W budowie</span></div><section class="panel empty-panel"><span class="card-icon">${module.icon}</span><h2>Moduł nie jest jeszcze gotowy do pracy</h2><p>To makieta. Nie zapisuje danych ani nie korzysta jeszcze z funkcji produkcyjnych.</p><a class="button" href="#/">Wróć do panelu</a></section>`;
}
function render() {
  selector.hidden = true;
  document.body.classList.remove('modern-home');
  const account = document.querySelector('#session-account');
  if (account) {
    account.hidden = !sharedSession.member;
    account.querySelector('span').textContent = displayEmployeeName(
      sharedSession.member?.email || sharedSession.member?.id || '',
    );
  }
  if (!sharedSession.member) {
    navigation.innerHTML = '';
    content.innerHTML =
      '<section class="panel session-login"><div class="eyebrow">EMBURN MES 2.0</div><h1>Logowanie</h1><p>Zaloguj się raz, aby korzystać z dostępnych modułów.</p><form id="session-login" class="demo-form"><label>E-mail<input name="email" type="email" autocomplete="username" required></label><label>Wybierz konto<select data-login-accounts aria-label="Wybierz konto"></select></label><label>Hasło<input name="password" type="password" autocomplete="current-password" required></label><button class="button">Zaloguj</button></form><p id="session-status" role="status"></p></section>';
    bindLoginAccounts(content.querySelector('#session-login'));
    content.querySelector('#session-login').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget),
        status = content.querySelector('#session-status');
      try {
        const m = await sharedSession.signIn(String(f.get('email')), String(f.get('password')));
        render();
        refreshInbox?.();
      } catch (err) {
        const detail = String(err?.message || '').toLocaleLowerCase('pl-PL');
        status.textContent = /invalid login credentials|invalid credentials/.test(detail)
          ? 'Nieprawidłowy e-mail lub hasło. Sprawdź dane i spróbuj ponownie.'
          : /failed to fetch|network|timeout|timed out/.test(detail)
            ? 'Nie udało się połączyć z serwerem. Sprawdź połączenie z internetem i spróbuj ponownie.'
            : 'Nie udało się zalogować. Sprawdź dane lub spróbuj ponownie za chwilę.';
      }
    };
    return;
  }
  const route = location.hash.replace(/^#\/?/, '').replace(/\/$/, '');
  content.classList.toggle(
    'document-wide',
    [
      'modul/e-order',
      'modul/box-paleta',
      'modul/packing-list',
      'modul/zamowienia',
      'modul/tds',
      'modul/bobina',
      'modul/pakowanie',
      'modul/klejenie',
      'bobina-online',
    ].includes(route),
  );
  content.classList.toggle(
    'production-wide',
    ['modul/bobina', 'modul/pakowanie', 'modul/klejenie', 'bobina-online'].includes(route),
  );
  if (route !== 'modul/ppwr') {
    content.style.maxWidth = '';
    content.style.width = '';
    content.style.margin = '';
    content.style.padding = '';
  }
  document.body.classList.toggle(
    'auth-bobina-route',
    route === 'modul/bobina' || route === 'bobina-online',
  );
  selector.hidden = !!route;
  document.body.classList.toggle('modern-home', modern && !route);
  renderNav(route);
  if (!route) renderHome();
  else if (route === 'administracja' && sharedSession.member.role === 'admin')
    mountGlobalAdmin(content);
  else if (route === 'administracja')
    content.innerHTML =
      '<section class="panel empty-panel"><div class="eyebrow">DOSTĘP</div><h1>Administracja dostępna dla Administratora</h1><p>Zaloguj się kontem administratora w panelu głównym.</p></section>';
  else if (route === 'bobina-online' && moduleAllowed('bobina')) mountOnlineBobina(content);
  else {
    const module = modules.find((m) => route === `modul/${m.id}`);
    if (module) renderModule(module);
    else {
      content.innerHTML =
        '<section class="panel empty-panel"><h1>Nie znaleziono strony</h1><a class="button" href="#/">Wróć do panelu</a></section>';
    }
  }
  closeMenu();
}
menuToggle.addEventListener('click', () => {
  const opened = document.body.classList.toggle('menu-open');
  menuToggle.setAttribute('aria-expanded', String(opened));
  document.querySelector('#menuBackdrop').hidden = !opened;
  if (opened) document.querySelector('#menuClose').focus();
});
document.addEventListener('click', (event) => {
  const push = document.querySelector('#push-settings');
  if (push.open && !push.contains(event.target)) push.open = false;
});
document.addEventListener('keydown', (event) => {
  const push = document.querySelector('#push-settings');
  if (event.key === 'Escape' && push.open) {
    push.open = false;
    push.querySelector('summary').focus();
  }
});
window.addEventListener('hashchange', render);
window.addEventListener('mes2-session-ended', () => {
  location.hash = '#/';
  render();
});
document.querySelector('#session-logout').onclick = () =>
  sharedSession
    .signOut()
    .catch(() =>
      alert('Sesja lokalna została zakończona, ale serwer nie potwierdził wylogowania.'),
    );
content.innerHTML = '<section class="panel">Sprawdzam sesję…</section>';
sharedSession.initialize().then(() => render());

// On small screens notification controls live in the navigation drawer.
const shellMedia = matchMedia('(max-width: 850px)');
const desktopTools = document.querySelector('#desktop-shell-tools');
const mobileTools = document.querySelector('#mobile-shell-tools');
const shellTools = [
  document.querySelector('#schedule-inbox'),
  selector,
  document.querySelector('#push-settings'),
];
function placeShellTools() {
  const target = shellMedia.matches ? mobileTools : desktopTools;
  for (const tool of shellTools) {
    if (tool.parentElement !== target) {
      tool.open = false;
      target.append(tool);
    }
  }
}
placeShellTools();
shellMedia.addEventListener('change', placeShellTools);
const closeMenu = () => {
  document.body.classList.remove('menu-open');
  menuToggle.setAttribute('aria-expanded', 'false');
  document.querySelector('#menuBackdrop').hidden = true;
};
document.querySelector('#menuClose').addEventListener('click', () => {
  closeMenu();
  menuToggle.focus();
});
document.querySelector('#menuBackdrop').addEventListener('click', closeMenu);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('menu-open')) {
    closeMenu();
    menuToggle.focus();
  }
});
navigation.addEventListener('click', (e) => {
  if (e.target.closest('a')) closeMenu();
});
const refreshInbox = installInbox();
sharedSession.initialize().then(() => refreshInbox?.());

installReleaseNotice();

installPushSettings();
