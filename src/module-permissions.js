import { warnOptional } from './error-feedback.js?v=mes2-42';
import { sharedSession } from './shared-session.js?v=mes2-42';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const names = { admin: 'Administrator', owner: 'Właściciel', operator: 'Operator' };
export async function mountModulePermissions(root, moduleKey, moduleName) {
  const api = sharedSession.client;
  if (
    !sharedSession.permissions.has('system.permissions.manage') &&
    sharedSession.member?.role !== 'admin'
  ) {
    root.innerHTML = '<p>Brak uprawnienia do zarządzania.</p>';
    return;
  }
  async function render(message = '') {
    root.innerHTML = '<section class="panel">Wczytywanie uprawnień…</section>';
    let data;
    try {
      data = await api.request('rpc/mes2_admin_permissions', { method: 'POST', body: {} });
    } catch (e) {
      root.innerHTML = '<section class="panel" role="alert">' + esc(e.message) + '</section>';
      return;
    }
    const accounts = data.users || [];
    const accountList = accounts
      .map(
        (u) =>
          `<li><span><strong>${esc(u.email || 'Konto bez e-maila')}</strong><small>${esc(names[u.role] || u.role)} · ${u.active ? 'aktywne' : 'zablokowane'}</small><details><summary>Identyfikator konta</summary><small>${esc(u.user_id)}</small></details></span></li>`,
      )
      .join('');
    const accountForm = accounts.length
      ? `<form data-account-form class="demo-form">
   <label>Konto<select name="user" required>${accounts.map((u) => `<option value="${esc(u.user_id)}">${esc(u.email || u.user_id)} · ${esc(names[u.role] || u.role)}</option>`).join('')}</select></label>
   <label>Rola<select name="role">${['operator', 'owner', 'admin'].map((r) => `<option value="${r}">${names[r]}</option>`).join('')}</select></label>
   <label>Status<select name="active"><option value="true">Aktywne</option><option value="false">Zablokowane</option></select></label>
   <button class="button">Zapisz uprawnienia</button></form>`
      : '<p>Brak kont.</p>';
    root.innerHTML = `<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">KONFIGURACJA</span><h2>Uprawnienia · ${esc(moduleName)}</h2></div><p>Wspólne ustawienia z Administracją.</p></div><p>Wybierz konto według adresu e-mail. Zmiany roli i statusu obowiązują w całym MES.</p><ul>${accountList || '<li>Brak kont.</li>'}</ul>${accountForm}<p class="panel-note">Szczegółowe prawa ról i kont ustawisz w Administracji.</p><p data-permission-status role="status">${esc(message)}</p><p><a href="#/administracja">Otwórz Administrację</a></p></section>`;
    const status = root.querySelector('[data-permission-status]');
    const save = async (name, body) => {
      try {
        await api.request('rpc/' + name, { method: 'POST', body });
        let message = 'Zapisano uprawnienia we wspólnej Administracji.';
        try {
          await sharedSession.verify(sharedSession.member?.email);
        } catch {
          message += ' Nie udało się odświeżyć sesji. Zaloguj się ponownie.';
        }
        await render(message);
      } catch (e) {
        status.textContent = e.message;
        status.setAttribute('role', 'alert');
        try {
          await render('Nie zapisano zmiany: ' + e.message);
        } catch {
          warnOptional('module-permissions: opcjonalna operacja nie powiodła się.');
        }
      }
    };
    const accountFormElement = root.querySelector('[data-account-form]');
    if (accountFormElement) {
      const sync = () => {
        const u = accounts.find((a) => a.user_id === accountFormElement.elements.user.value);
        if (u) {
          accountFormElement.elements.role.value = u.role;
          accountFormElement.elements.active.value = String(u.active);
        }
      };
      accountFormElement.elements.user.onchange = sync;
      sync();
      accountFormElement.onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(accountFormElement);
        await save('mes2_admin_set_member', {
          p_user: f.get('user'),
          p_role: f.get('role'),
          p_active: f.get('active') === 'true',
        });
      };
    }
  }
  await render();
}
