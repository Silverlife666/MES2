import { bindLoginAccounts } from './login-accounts.js?v=mes2-43';
import { mountTool } from './tool-modules.js?v=mes2-43';
import { installProductionResponsive } from './production-responsive.js?v=mes2-43';
import { installInbox } from './parity-tools.js?v=mes2-43';
import { installPushSettings } from './push-settings.js?v=mes2-43';
import { installReleaseNotice } from './releases.js?v=mes2-43';
import { installChannelVersion } from './channel-version.js?v=mes2-43';
import { sharedSession } from './shared-session.js?v=mes2-43';
import { modules } from './modules.js?v=mes2-43';
import { mountWorkspace } from './workspace-modules.js?v=mes2-43';
import { mountInventory } from './inventory.js?v=mes2-43';

import { mountOnlineBobina } from './bobina-online.js?v=mes2-43';
import { mountGlobalAdmin } from './admin-online.js?v=mes2-43';
import { mountPakowanie } from './pakowanie.js?v=mes2-43';
import { mountKlejenie } from './klejenie.js?v=mes2-43';
import { mountKarta } from './karta.js?v=mes2-43';
import { mountAtm } from './atm.js?v=mes2-43';
import { mountPackingList } from './packing-list.js?v=mes2-43';
import { mountHarmonogram } from './harmonogram.js?v=mes2-43';
import { mountDostawy } from './dostawy.js?v=mes2-43';
import { mountZamowienia } from './zamowienia.js?v=mes2-43';
import { mountTds } from './tds.js?v=mes2-43';
import { mountPpwr } from './ppwr.js?v=mes2-43';
import { mountHala } from './hala.js?v=mes2-43';
import { displayEmployeeName } from './member-label.js?v=mes2-43';
import { mountClientPortalAdmin } from './client-portal-admin.js?v=mes2-43';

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
  `<a class="nav-link ${active ? 'active' : ''}" href="${href}"><span class="nav-icon">${icon}</span>${escapeHtml(label)}</a>`;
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
    navLink('#/', '◫', 'Panel główny', route === '') +
    visible
      .map((m) => navLink(`#/modul/${m.id}`, m.icon, moduleName(m), route === `modul/${m.id}`))
      .join('') +
    (role === 'admin'
      ? '<div class="nav-title nav-admin">ZARZĄDZANIE</div>' +
        navLink('#/administracja', '⚙', 'Administracja', route === 'administracja')
      : '');
}
function renderHome() {
  const visible = modules.filter((m) => moduleAllowed(m.id)),
    groups = [...new Set(visible.map((m) => m.group))],
    role = sharedSession.member?.role;
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">PANEL GŁÓWNY</div><h1>Witaj w Emburn MES</h1><p>Zalogowano jako: ${role === 'admin' ? 'Administrator' : role === 'owner' ? 'Właściciel' : 'Operator'}. Wybierz dostępny obszar pracy.</p></div><div class="environment"><span class="dot"></span> Środowisko firmowe</div></div><section class="intro"><div><span class="intro-label">SYSTEM 2.0</span><h2>Wszystko w jednym miejscu</h2><p>Wspólny punkt dostępu do produkcji, planowania i dokumentów.</p></div><span class="intro-mark" aria-hidden="true">E</span></section><div class="section-heading"><div><h2>Obszary pracy</h2><p>Widok ograniczony do modułów dostępnych dla wybranej roli.</p></div><span>${visible.length} modułów</span></div>${groups
    .map(
      (group) =>
        `<section class="module-group"><h3>${escapeHtml(group)}</h3><div class="cards">${visible
          .filter((m) => m.group === group)
          .map(
            (m) =>
              `<a class="card" href="#/modul/${m.id}"><span class="card-icon">${m.icon}</span><span class="card-body"><strong>${escapeHtml(moduleName(m))}</strong><small>${escapeHtml(m.description)}</small></span><span class="arrow">→</span></a>`,
          )
          .join('')}</div></section>`,
    )
    .join('')}`;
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
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">${escapeHtml(module.group.toUpperCase())}</div><h1>${escapeHtml(module.name)}</h1><p>${escapeHtml(module.description)}</p></div><span class="pill">W przygotowaniu</span></div><section class="panel empty-panel"><span class="card-icon">${module.icon}</span><h2>Moduł oczekuje na przeniesienie</h2><p>To bezpieczna makieta. Dane ani funkcje obecnej aplikacji nie zostały jeszcze podłączone.</p><a class="button" href="#/">Wróć do panelu</a></section>`;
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
        status.textContent = err.message;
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
