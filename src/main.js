import { bindLoginAccounts } from './login-accounts.js?v=mes2-55';
import { mountTool } from './tool-modules.js?v=mes2-55';
import { installProductionResponsive } from './production-responsive.js?v=mes2-55';
import { installInbox } from './parity-tools.js?v=mes2-55';
import { installPushSettings } from './push-settings.js?v=mes2-55';
import { installReleaseNotice } from './releases.js?v=mes2-55';
import { installChannelVersion } from './channel-version.js?v=mes2-55';
import { sharedSession } from './shared-session.js?v=mes2-55';
import { modules } from './modules.js?v=mes2-55';
import { mountWorkspace } from './workspace-modules.js?v=mes2-55';
import { mountInventory } from './inventory.js?v=mes2-55';
import { mountDashboardReview } from './dashboard-review.js?v=mes2-55';

import { mountOnlineBobina } from './bobina-online.js?v=mes2-55';
import { mountGlobalAdmin } from './admin-online.js?v=mes2-55';
import { mountPakowanie } from './pakowanie.js?v=mes2-55';
import { mountKlejenie } from './klejenie.js?v=mes2-55';
import { mountKarta } from './karta.js?v=mes2-55';
import { mountAtm } from './atm.js?v=mes2-55';
import { mountPackingList } from './packing-list.js?v=mes2-55';
import { mountHarmonogram } from './harmonogram.js?v=mes2-55';
import { mountDostawy } from './dostawy.js?v=mes2-55';
import { mountZamowienia } from './zamowienia.js?v=mes2-55';
import { mountTds } from './tds.js?v=mes2-55';
import { mountPpwr } from './ppwr.js?v=mes2-55';
import { mountHala } from './hala.js?v=mes2-55';
import { displayEmployeeName } from './member-label.js?v=mes2-55';
import { mountClientPortalAdmin } from './client-portal-admin.js?v=mes2-55';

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
const navLink = (href, icon, label, active) =>
  `<a class="nav-link ${active ? 'active' : ''}" href="${href}"${active ? ' aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${icon}</span><span class="nav-link-label">${escapeHtml(label)}</span></a>`;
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
    navLink('#/', '◫', 'Panel główny', route === '') +
    visible
      .map((m) => navLink(`#/modul/${m.id}`, m.icon, moduleName(m), route === `modul/${m.id}`))
      .join('') +
    (role === 'admin'
      ? '<div class="nav-title nav-admin">ZARZĄDZANIE</div>' +
        navLink('#/administracja', '⚙', 'Administracja', route === 'administracja')
      : '');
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
    quickIds = ['harmonogram', 'dostawy', 'magazyn'],
    quick = quickIds.map((id) => byId.get(id)).filter(Boolean),
    processModules = ['bobina', 'pakowanie', 'klejenie'].map((id) => byId.get(id)).filter(Boolean),
    primaryProcessIds = new Set(['bobina', 'pakowanie', 'klejenie', 'hala']),
    secondary = visible.filter(
      (m) => !quick.some((item) => item.id === m.id) && !primaryProcessIds.has(m.id),
    ),
    otherGroups = [...new Set(secondary.map((m) => m.group))];
  const moduleCard = (m, featured = false) =>
    `<a class="home-work${featured ? ' home-work-featured' : ''}" href="#/modul/${m.id}"><span class="home-work-icon" aria-hidden="true">${m.icon}</span><span class="home-work-copy"><strong>${escapeHtml(moduleName(m))}</strong><small>${escapeHtml(m.description)}</small></span><span class="home-work-arrow" aria-hidden="true">→</span></a>`;
  const stage = (module, index, metric, label) =>
    `<a class="home-stage" href="#/modul/${module.id}"><span class="home-stage-index">0${index}</span><span class="home-stage-copy"><strong>${escapeHtml(module.name)}</strong><small>${label}</small></span><span class="home-stage-value" data-${metric}>—</span></a>`;
  content.innerHTML = `<div class="home-dashboard"><section class="home-overview" aria-label="Pulpit produkcji"><div class="home-overview-lead"><div class="home-overview-meta"><span class="home-overview-kicker">EMBURN MES · CENTRUM PRACY</span><span class="home-environment"><span class="dot" aria-hidden="true"></span>Środowisko firmowe · Aktywne</span></div><h1>Dzień dobry, ${escapeHtml(name || (role === 'admin' ? 'Administrator' : role === 'owner' ? 'Właściciel' : ''))}</h1><p>Produkcja, planowanie i dokumenty w jednym miejscu.</p><div class="home-overview-actions">${byId.has('hala') ? '<a class="home-overview-primary" href="#/modul/hala">Otwórz Halę <span aria-hidden="true">→</span></a>' : ''}${byId.has('harmonogram') ? '<a class="home-overview-secondary" href="#/modul/harmonogram">Plan produkcji</a>' : ''}</div></div>${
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
  }</section><div data-dashboard-review></div>${quick.length ? `<section class="home-section home-section-planning"><div class="home-section-heading"><div><h2>Planowanie i magazyn</h2><p>Plany, zadania biurowe i dostępne stany.</p></div></div><div class="home-work-grid">${quick.map((m) => moduleCard(m, true)).join('')}</div></section>` : ''}${otherGroups
    .map(
      (group) =>
        `<section class="home-section"><div class="home-section-heading"><div><h2>${escapeHtml(group)}</h2></div></div><div class="home-work-grid home-work-grid-secondary">${secondary
          .filter((m) => m.group === group)
          .map((m) => moduleCard(m))
          .join('')}</div></section>`,
    )
    .join('')}<div class="home-module-count">Dostępne moduły: ${visible.length}</div></div>`;
  const live = content.querySelector('[data-home-live]');
  const productionPromise = ['bobina', 'pakowanie', 'klejenie', 'hala'].some((id) => byId.has(id))
    ? sharedSession.client.request('rpc/mes2_hall_snapshot', { method: 'POST', body: {} })
    : null;
  void mountDashboardReview(
    content.querySelector('[data-dashboard-review]'),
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
        live.classList.remove('is-error');
        live.querySelector('[data-flow-open]')?.replaceChildren(`${number(open.length)}`);
        live.querySelector('[data-flow-packing]')?.replaceChildren(`${number(wip1)}`);
        live.querySelector('[data-flow-glue]')?.replaceChildren(`${number(wip2)}`);
      })
      .catch(() => {
        if (live?.isConnected) {
          live.classList.add('is-error');
          const error = content.querySelector('[data-home-error]');
          if (error) {
            error.hidden = false;
            error.textContent =
              'Nie udało się pobrać stanu produkcji. Otwórz Halę, aby spróbować ponownie.';
          }
        }
      });
  } else {
    const error = content.querySelector('[data-home-error]');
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
