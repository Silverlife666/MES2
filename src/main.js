import { modules } from './modules.js';
import { mountBobina } from './bobina.js?v=demo-web-20261222-9';
import { mountOnlineBobina } from './bobina-online.js?v=bobina-import-dialog-20261222-1';
import { mountGlobalAdmin } from './admin-online.js?v=admin-confirm-20261222-8';
import { mountPakowanie } from './pakowanie.js?v=demo-web-20261221-2';
import { mountKlejenie } from './klejenie.js?v=demo-web-20261221-2';
import { mountKarta } from './karta.js?v=demo-web-20261221-2';
import { mountAtm } from './atm.js';
import { mountPackingList } from './packing-list.js';
import { mountHarmonogram } from './harmonogram.js';
import { mountDostawy } from './dostawy.js';
import { mountZamowienia } from './zamowienia.js';
import { mountTds } from './tds.js';
import { mountPpwr } from './ppwr.js';
import { mountHala } from './hala.js?v=demo-web-20261221-2';
import { DEMO_ROLE_KEY, getDemoRole, setDemoRole } from './demo-role.js';

const content = document.querySelector('#content');
const navigation = document.querySelector('#navigation');
const menuToggle = document.querySelector('#menuToggle');
const rolePreview = document.querySelector('#globalRolePreview');
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const moduleName = m => m.id === 'dostawy' ? 'Harmonogram - Biuro' : m.name;
const navLink = (href, icon, label, active) => `<a class="nav-link ${active ? 'active' : ''}" href="${href}"><span class="nav-icon">${icon}</span>${escapeHtml(label)}</a>`;
const defaultModuleAccess = {operator:new Set(['bobina','pakowanie','klejenie','karta','atm','harmonogram','dostawy']),owner:new Set(modules.map(m=>m.id)),admin:new Set(modules.map(m=>m.id))};
function moduleAllowed(id,role=getDemoRole()) {
  if(role==='admin')return true;
  try { const saved=JSON.parse(localStorage.getItem('mes2-demo-role-preview-rbac-v1')||'null');const key=`module.${id}.access`,entry=saved?.catalog?.find(p=>p.key===key);if(entry)return Boolean(saved.roles?.[role]?.[key]); } catch {}
  return defaultModuleAccess[role]?.has(id)??false;
}
function renderNav(route) {
  const role=getDemoRole(),visible=modules.filter(m=>moduleAllowed(m.id,role));
  navigation.innerHTML = navLink('#/', '◫', 'Panel główny', route === '') + visible.map(m => navLink(`#/modul/${m.id}`, m.icon, moduleName(m), route === `modul/${m.id}`)).join('') + (role==='admin'?'<div class="nav-title nav-admin">ZARZĄDZANIE</div>' + navLink('#/administracja', '⚙', 'Administracja', route === 'administracja'):'');
}
function renderHome() {
  const visible=modules.filter(m=>moduleAllowed(m.id)),groups=[...new Set(visible.map(m=>m.group))],role=getDemoRole();
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">PANEL GŁÓWNY</div><h1>Witaj w Emburn MES</h1><p>Podgląd aplikacji jako: ${role==='admin'?'Administrator demo':role==='owner'?'Właściciel demo':'Operator demo'}. Wybierz dostępny obszar pracy.</p></div><div class="environment"><span class="dot"></span> Tryb demonstracyjny</div></div><section class="intro"><div><span class="intro-label">SYSTEM 2.0</span><h2>Wszystko w jednym miejscu</h2><p>Wspólny punkt dostępu do produkcji, planowania i dokumentów.</p></div><span class="intro-mark" aria-hidden="true">E</span></section><div class="section-heading"><div><h2>Obszary pracy</h2><p>Widok ograniczony do modułów dostępnych dla wybranej roli.</p></div><span>${visible.length} modułów</span></div>${groups.map(group => `<section class="module-group"><h3>${escapeHtml(group)}</h3><div class="cards">${visible.filter(m => m.group === group).map(m => `<a class="card" href="#/modul/${m.id}"><span class="card-icon">${m.icon}</span><span class="card-body"><strong>${escapeHtml(moduleName(m))}</strong><small>${escapeHtml(m.description)}</small></span><span class="arrow">→</span></a>`).join('')}</div></section>`).join('')}`;
}
function renderModule(module) {
  if(!moduleAllowed(module.id)){content.innerHTML=`<section class="panel empty-panel"><div class="eyebrow">PODGLĄD DEMO</div><h1>Brak dostępu do modułu</h1><p>Rola ${getDemoRole()==='owner'?'Właściciel':'Operator'} nie ma włączonego dostępu do ${escapeHtml(moduleName(module))} w ustawieniach testowych.</p><a class="button" href="#/">Wróć do panelu</a></section>`;return}
  if (module.id === 'harmonogram') { mountHarmonogram(content); return; }
  if (module.id === 'dostawy') { mountDostawy(content); return; }
  if (module.id === 'zamowienia') { mountZamowienia(content); return; }
  if (module.id === 'tds') { mountTds(content); return; }
  if (module.id === 'ppwr') { mountPpwr(content); return; }
  if (module.id === 'hala') { mountHala(content); return; }
  if (module.id === 'packing-list') { mountPackingList(content); return; }
  if (module.id === 'bobina') { mountOnlineBobina(content); return; }
  if (module.id === 'pakowanie') {
    try { mountPakowanie(content); }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      content.innerHTML = `<section class="panel empty-panel" role="alert"><div class="eyebrow">BŁĄD MODUŁU</div><h1>Nie udało się otworzyć Pakowania</h1><p>${escapeHtml(message)}</p><button class="button" type="button" onclick="location.reload()">Odśwież aplikację</button></section>`;
      console.error('Pakowanie module failed to mount:', error);
    }
    return;
  }
  if (module.id === 'klejenie') {
    try { mountKlejenie(content); }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      content.innerHTML = `<section class="panel empty-panel" role="alert"><div class="eyebrow">BŁĄD MODUŁU</div><h1>Nie udało się otworzyć Klejenia</h1><p>${escapeHtml(message)}</p><button class="button" type="button" onclick="location.reload()">Odśwież aplikację</button></section>`;
      console.error('Klejenie module failed to mount:', error);
    }
    return;
  }
  if (module.id === 'karta') {
    try { mountKarta(content); }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      content.innerHTML = `<section class="panel empty-panel" role="alert"><div class="eyebrow">BŁĄD MODUŁU</div><h1>Nie udało się otworzyć Karty pracy</h1><p>${escapeHtml(message)}</p></section>`;
      console.error('Karta pracy module failed to mount:', error);
    }
    return;
  }
  if (module.id === 'atm') {
    try { mountAtm(content); }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      content.innerHTML = `<section class="panel empty-panel" role="alert"><div class="eyebrow">BŁĄD MODUŁU</div><h1>Nie udało się otworzyć ATM</h1><p>${escapeHtml(message)}</p></section>`;
      console.error('ATM module failed to mount:', error);
    }
    return;
  }
  content.innerHTML = `<div class="page-heading"><div><div class="eyebrow">${escapeHtml(module.group.toUpperCase())}</div><h1>${escapeHtml(module.name)}</h1><p>${escapeHtml(module.description)}</p></div><span class="pill">W przygotowaniu</span></div><section class="panel empty-panel"><span class="card-icon">${module.icon}</span><h2>Moduł oczekuje na przeniesienie</h2><p>To bezpieczna makieta. Dane ani funkcje obecnej aplikacji nie zostały jeszcze podłączone.</p><a class="button" href="#/">Wróć do panelu</a></section>`;
}
function render() {
  const route = location.hash.replace(/^#\/?/, '').replace(/\/$/, '');
  if(rolePreview){rolePreview.value=getDemoRole();rolePreview.closest('.global-role-preview').hidden=route==='modul/bobina'||route==='bobina-online';}
  if (route !== 'modul/ppwr') {
    content.style.maxWidth = '';
    content.style.width = '';
    content.style.margin = '';
    content.style.padding = '';
  }
  document.body.classList.toggle('auth-bobina-route',route==='modul/bobina'||route==='bobina-online');
  renderNav(route);
  if (!route) renderHome();
  else if (route === 'administracja' && getDemoRole()==='admin') mountGlobalAdmin(content);
  else if (route === 'administracja') content.innerHTML='<section class="panel empty-panel"><div class="eyebrow">PODGLĄD DEMO</div><h1>Administracja dostępna dla Administratora</h1><p>Użyj przełącznika „Podgląd demo” w prawym górnym rogu, aby wrócić do roli Administratora.</p></section>';
  else if (route === 'bobina-online') mountOnlineBobina(content);
  else if (route === 'bobina-demo') mountBobina(content);
  else { const module = modules.find(m => route === `modul/${m.id}`); if (module) renderModule(module); else { content.innerHTML = '<section class="panel empty-panel"><h1>Nie znaleziono strony</h1><a class="button" href="#/">Wróć do panelu</a></section>'; } }
  document.body.classList.remove('menu-open'); menuToggle.setAttribute('aria-expanded', 'false');
}
menuToggle.addEventListener('click', () => { const opened = document.body.classList.toggle('menu-open'); menuToggle.setAttribute('aria-expanded', String(opened)); });
rolePreview.value=getDemoRole();
rolePreview.addEventListener('change',()=>{setDemoRole(rolePreview.value);render()});
window.addEventListener('mes2-demo-role-changed',event=>{if(rolePreview&&event.detail?.role)rolePreview.value=event.detail.role;const route=location.hash.replace(/^#\/?/,'').replace(/\/$/,'');renderNav(route)});
window.addEventListener('hashchange', render);
render();
