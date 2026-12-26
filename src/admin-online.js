import { warnOptional } from './error-feedback.js?v=mes2-43';
import { mountBackupPanel } from './parity-tools.js?v=mes2-43';
import { sharedSession } from './shared-session.js?v=mes2-43';
import { createProductionAuth } from './auth-production.js?v=mes2-43';
import { productionProject } from './production-project.js?v=mes2-43';
import { modules } from './modules.js?v=mes2-43';
import { mountChannelStatus } from './channel-status.js?v=mes2-43';

const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const roleNames = { operator: 'Operator', owner: 'Właściciel', admin: 'Administrator' };
export function confirmAdminAction(message) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'online-edit-dialog';
    dialog.innerHTML =
      '<h2>Potwierdź operację</h2><p></p><div class="online-dialog-actions"><button type="button" data-cancel>Anuluj</button><button type="button" class="button" data-confirm>Potwierdź</button></div>';
    dialog.querySelector('p').textContent = message;
    const finish = (value) => {
      dialog.remove();
      resolve(value);
    };
    dialog.querySelector('[data-cancel]').onclick = () => finish(false);
    dialog.querySelector('[data-confirm]').onclick = () => finish(true);
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish(false);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
function promptAccountPassword(email) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'online-edit-dialog';
    dialog.innerHTML =
      '<form class="demo-form"><h2>Zmień hasło</h2><p></p><label>Nowe hasło<input type="password" name="password" minlength="12" autocomplete="new-password" required></label><label>Powtórz hasło<input type="password" name="repeat" autocomplete="new-password" required></label><p data-error role="alert"></p><div class="online-dialog-actions"><button type="button" data-cancel>Anuluj</button><button class="button">Zapisz hasło</button></div></form>';
    dialog.querySelector('p').textContent = email;
    const finish = (value) => {
      dialog.remove();
      resolve(value);
    };
    dialog.querySelector('[data-cancel]').onclick = () => finish(null);
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      finish(null);
    });
    dialog.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      if (f.elements.password.value !== f.elements.repeat.value) {
        dialog.querySelector('[data-error]').textContent = 'Hasła są różne.';
        return;
      }
      const password = f.elements.password.value;
      f.reset();
      finish(password);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
const permissionPanels = [
  {
    id: 'stages',
    title: 'Produkcja · etapy 1–4',
    description:
      'Wspólne konta i szczegółowe prawa dla Bobiny, Pakowania, Klejenia oraz Karty pracy.',
    modules: ['bobina', 'pakowanie', 'klejenie', 'karta'],
  },
  {
    id: 'access',
    title: 'Dostęp do modułów',
    description:
      'Dla tych modułów ustawiasz wyłącznie dostęp: tak albo nie. Logowanie własne PPWR pozostaje niezależne.',
    modules: ['hala', 'packing-list', 'zamowienia', 'tds', 'ppwr', 'e-order', 'box-paleta'],
  },
  {
    id: 'atm',
    title: 'ATM · osobna strefa',
    description:
      'Oddzielny zestaw praw Operatora, Właściciela i Administratora, zgodny z modułem ATM 1.0.',
    modules: ['atm'],
  },
  {
    id: 'planning',
    title: 'Plan produkcji i Harmonogram – Biuro',
    description:
      'Konta i uprawnienia zarządzane centralnie. W modułach pozostają funkcje planowania i danych.',
    modules: ['harmonogram', 'dostawy'],
  },
  {
    id: 'system',
    title: 'Administracja systemu',
    description: 'Dostęp do centralnego zarządzania kontami i prawami.',
    modules: ['system'],
  },
];

export function mountGlobalAdmin(root) {
  const api = sharedSession.client;
  let actor = sharedSession.member;
  let previewRole = 'operator';
  const showError = (element, error) => {
    element.textContent = error?.message || String(error);
    element.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  };
  const login = () => {
    root.innerHTML =
      '<section class="panel"><h2>Brak dostępu do administracji</h2><a href="#/">Wróć do panelu</a></section>';
  };
  async function render(message = '') {
    if (!actor) {
      login(message);
      return;
    }
    root.innerHTML = '<section class="panel"><p>Wczytuję użytkowników i uprawnienia…</p></section>';
    let data;
    try {
      data = await api.request('rpc/mes2_admin_permissions', { method: 'POST', body: {} });
    } catch (error) {
      const missing = error.message.includes('(404)'),
        heading = missing
          ? 'Brakuje migracji globalnych uprawnień.'
          : 'Nie udało się wczytać ustawień administracyjnych.';
      root.innerHTML = `<div class="page-heading"><div><div class="eyebrow">ZARZĄDZANIE</div><h1>Użytkownicy i uprawnienia</h1></div><span class="pill">Test Supabase</span></div>${missing ? '<div class="warning"><strong>Brakuje migracji globalnych uprawnień.</strong> Zastosuj <code>backend/011-global-permissions-test.sql</code> wyłącznie w odizolowanym projekcie testowym, a potem odśwież stronę.</div>' : ''}<section class="panel"><p><strong>${esc(heading)}</strong></p><p>${esc(error.message)}</p><button class="button" id="admin-logout">Wyloguj</button></section>`;
      root.querySelector('#admin-logout').onclick = async () => {
        await sharedSession.signOut();
        actor = null;
        login('Wylogowano.');
      };
      return;
    }
    try {
      localStorage.setItem(
        'mes2-login-emails',
        JSON.stringify(
          (data.users || [])
            .map((u) => u.email)
            .filter(Boolean)
            .sort(),
        ),
      );
    } catch {
      warnOptional('admin-online: opcjonalna operacja nie powiodła się.');
    }
    const catalog = data.catalog || [],
      roles = Object.fromEntries((data.roles || []).map((r) => [r.role, r.permissions || {}]));
    const newAdminCatalogReady = catalog.some(
      (p) => p.key === 'atm.entry.add' && p.module === 'atm',
    );
    const previewHtml = permissionPanels
      .map((panel) => {
        const groups = panel.modules
          .map((moduleKey) => {
            const permissions = catalog.filter((p) => p.module === moduleKey);
            if (!permissions.length) return '';
            const moduleName =
              modules.find((m) => m.id === moduleKey)?.name ||
              { system: 'Administracja systemu' }[moduleKey] ||
              moduleKey;
            const enabled = permissions.filter(
              (p) => previewRole === 'admin' || Boolean(roles[previewRole]?.[p.key]),
            );
            return `<div class="role-preview-module"><strong>${esc(moduleName)}</strong><span>${enabled.length} / ${permissions.length} praw włączonych</span><small>${enabled.map((p) => esc(p.title)).join(' · ') || 'Brak dostępu'}</small></div>`;
          })
          .join('');
        return groups
          ? `<section class="role-preview-group"><h4>${esc(panel.title)}</h4><div>${groups}</div></section>`
          : '';
      })
      .join('');
    const roleDefaultsHtml = permissionPanels
      .map((panel) => {
        const groups = panel.modules
          .map((moduleKey) => {
            const permissions = catalog.filter((p) => p.module === moduleKey);
            if (!permissions.length) return '';
            const moduleName =
              modules.find((m) => m.id === moduleKey)?.name ||
              { system: 'Administracja systemu' }[moduleKey] ||
              moduleKey;
            return `<details class="permission-group"><summary>${esc(moduleName)}</summary>${permissions.map((p) => `<div class="role-default-row"><span><strong>${esc(p.title)}</strong><small>${esc(p.description)}</small></span>${['operator', 'owner'].map((role) => `<label>${roleNames[role]}<input type="checkbox" data-role-default="${role}" data-permission-key="${esc(p.key)}" ${roles[role]?.[p.key] ? 'checked' : ''} ${p.key === 'system.permissions.manage' ? 'disabled' : ''}></label>`).join('')}<span class="admin-default">Administrator · zawsze włączone</span></div>`).join('')}</details>`;
          })
          .join('');
        return groups
          ? `<section class="admin-permission-panel"><h3>${esc(panel.title)}</h3><p>${esc(panel.description)}</p><div class="permission-modules">${groups}</div></section>`
          : '';
      })
      .join('');
    const userRows = (data.users || [])
      .map((user) => {
        const defaults = roles[user.role] || {},
          overrides = user.overrides || {};
        const sections = permissionPanels
          .map((panel) => {
            const groups = panel.modules
              .map((moduleKey) => {
                const permissions = catalog.filter((p) => p.module === moduleKey);
                if (!permissions.length) return '';
                const moduleName =
                  modules.find((m) => m.id === moduleKey)?.name ||
                  { system: 'Administracja systemu' }[moduleKey] ||
                  moduleKey;
                return `<details class="permission-group"><summary>${esc(moduleName)}</summary>${permissions
                  .map((p) => {
                    const effective = Object.hasOwn(overrides, p.key)
                      ? overrides[p.key]
                      : Boolean(defaults[p.key]);
                    const source = Object.hasOwn(overrides, p.key)
                      ? 'ustawienie użytkownika'
                      : 'domyślne dla roli';
                    return `<label class="permission-row"><span><strong>${esc(p.title)}</strong><small>${esc(p.description)} · ${source}</small></span><input type="checkbox" data-permission-user="${esc(user.user_id)}" data-permission-key="${esc(p.key)}" ${effective ? 'checked' : ''} ${p.key === 'system.permissions.manage' ? 'disabled' : ''} aria-label="${esc(p.title)}"></label>`;
                  })
                  .join('')}</details>`;
              })
              .join('');
            return groups
              ? `<section class="admin-permission-panel"><h4>${esc(panel.title)}</h4><p>${esc(panel.description)}</p><div class="permission-modules">${groups}</div></section>`
              : '';
          })
          .join('');
        const enabled = Object.values(overrides).filter(Boolean).length,
          overrideCount = Object.keys(overrides).length;
        return `<tr><td><input type="checkbox" data-user-select="${esc(user.user_id)}" ${user.user_id === actor.id ? 'disabled title="Nie można zmieniać własnego konta grupowo."' : ''} aria-label="Zaznacz konto"></td><td><strong>${esc(user.email || user.user_id)}</strong><small>${esc(user.user_id)}</small></td><td><select data-user-role="${esc(user.user_id)}"><option value="operator" ${user.role === 'operator' ? 'selected' : ''}>Operator</option><option value="owner" ${user.role === 'owner' ? 'selected' : ''}>Właściciel</option><option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Administrator</option></select></td><td><span class="status ${user.active ? 'on' : ''}">${user.active ? 'Aktywne' : 'Zablokowane'}</span>${user.email_confirmed ? '' : '<small>E-mail niepotwierdzony</small>'}</td><td><button class="button button-small" data-save-user="${esc(user.user_id)}">Zapisz rolę</button> <button class="button button-small" data-toggle-user="${esc(user.user_id)}" data-active="${!user.active}">${user.active ? 'Zablokuj' : 'Odblokuj'}</button> ${user.email_confirmed === false ? `<button class="button button-small" data-confirm-email="${esc(user.user_id)}">Potwierdź konto</button> ` : ''}<button class="button button-small" data-set-password="${esc(user.user_id)}">Zmień hasło</button> <button class="button button-small" data-reset-password="${esc(user.email || '')}">Reset hasła</button> <button class="button button-small danger" data-delete-user="${esc(user.user_id)}" ${user.user_id === actor.id ? 'disabled title="Nie można usunąć własnego konta."' : ''}>Usuń konto</button></td></tr><tr class="user-permissions-row"><td colspan="5"><details><summary>Uprawnienia · ${overrideCount ? `${overrideCount} nadpisań (${enabled} włączonych)` : 'domyślne dla roli'}</summary><div class="permission-modules">${sections}</div><button class="button button-small" data-reset-permissions="${esc(user.user_id)}">Przywróć uprawnienia domyślne roli</button></details></td></tr>`;
      })
      .join('');
    root.innerHTML = `<div class="page-heading"><div><div class="eyebrow">ZARZĄDZANIE · USTAWIENIA GLOBALNE</div><h1>Użytkownicy i uprawnienia</h1><p>Role określają dostęp domyślny. Administrator może nadpisać pojedyncze prawa pracownika w wybranym module.</p></div><button class="button" id="admin-logout">Wyloguj</button></div>
      <div class="warning"><strong>Projekt testowy:</strong> zmiany są zapisywane w odizolowanym Supabase testowym. Nie zmieniają dostępu do obecnego systemu produkcyjnego.</div>${newAdminCatalogReady ? '' : '<div class="warning"><strong>Brakuje katalogu paneli ATM/Karta/Harmonogram – Biuro.</strong> Zastosuj <code>backend/015-admin-panels-test.sql</code> wyłącznie w odizolowanym projekcie testowym, aby zobaczyć ich prawa.</div>'}
      <section class="panel channel-status-panel"><div class="panel-heading"><div><h2>Wersje kanałów</h2><p>Stan wersji zapisanych w manifestach wydań. Dla paczek prywatnych manifest nie potwierdza jeszcze, że plik można pobrać.</p></div><button class="button" type="button" data-channel-refresh>Sprawdź ponownie</button></div><div class="table-wrap"><table class="channel-status-table"><thead><tr><th>Kanał</th><th>Wersja</th><th>Sposób aktualizacji</th><th>Status publikacji</th></tr></thead><tbody data-channel-status><tr><td colspan="4">Sprawdzam manifesty kanałów…</td></tr></tbody></table></div><p class="panel-note" data-channel-checked></p></section>
      <section class="panel"><div class="panel-heading"><div><h2>Domyślne uprawnienia ról</h2><p>Zmiana domyślnych praw wpływa na użytkowników bez indywidualnego nadpisania. Administrator ma zawsze pełny dostęp.</p></div></div><section class="role-preview"><label for="permission-preview-role">Sprawdź uprawnienia dla roli<select id="permission-preview-role"><option value="operator" ${previewRole === 'operator' ? 'selected' : ''}>Operator</option><option value="owner" ${previewRole === 'owner' ? 'selected' : ''}>Właściciel</option><option value="admin" ${previewRole === 'admin' ? 'selected' : ''}>Administrator</option></select></label><p>Podgląd praw domyślnych. Zmiana roli tutaj niczego nie zapisuje.</p><div class="role-preview-groups">${previewHtml}</div></section>${roleDefaultsHtml}<p class="panel-note">Role są ustawiane centralnie. Dostęp do PPWR nie zastępuje jego dotychczasowego logowania.</p></section>
      <section class="panel"><div class="panel-heading"><div><h2>Użytkownicy i role</h2><p>Zmiana roli przywraca domyślne prawa tej roli. Zaznacz konta, aby zmienić im rolę grupowo lub usunąć konta.</p></div><span>${(data.users || []).length} kont</span></div><p id="admin-status" class="admin-users-status" role="status" aria-live="polite"></p><div class="card-form-actions admin-bulk-actions"><label>Rola dla zaznaczonych<select id="bulk-user-role"><option value="operator">Operator</option><option value="owner">Właściciel</option><option value="admin">Administrator</option></select></label><button class="button" id="apply-bulk-role" disabled>Zmień rolę zaznaczonych</button><button class="button danger" id="delete-selected-users" disabled>Usuń zaznaczone</button><span id="selected-user-count">Nie zaznaczono kont</span></div><div class="table-wrap"><table class="admin-users"><thead><tr><th><input type="checkbox" id="select-all-users" aria-label="Zaznacz wszystkie konta"></th><th>Użytkownik</th><th>Rola</th><th>Status</th><th>Operacje</th></tr></thead><tbody>${userRows || '<tr><td colspan="5">Brak członków środowiska testowego.</td></tr>'}</tbody></table></div><p class="panel-note">Usunięcie konta zachowuje identyfikatory w historii. Przywrócenie roli domyślnej czyści indywidualne nadpisania uprawnień.</p></section>
      <section class="panel"><div class="panel-heading"><div><h2>Dodaj użytkownika</h2><p>Wybierz zaproszenie e-mail lub utworzenie konta z hasłem.</p></div></div><form id="invite-user" class="demo-form"><label>E-mail użytkownika<input type="email" name="email" required autocomplete="off"></label><label>Rola<select name="role"><option value="operator">Operator</option><option value="owner">Właściciel</option><option value="admin">Administrator</option></select></label><label>Sposób dodania<select name="mode"><option value="invite">Wyślij zaproszenie</option><option value="create">Utwórz bez e-maila</option></select></label><label data-password-field hidden style="display:none">Hasło początkowe (minimum 9 znaków)<input type="password" name="password" minlength="9" autocomplete="new-password" disabled></label><button class="button" data-create-submit>Wyślij zaproszenie</button></form><p class="panel-note">Zapraszanie wymaga wdrożenia funkcji serwerowej <code>mes2-admin-user</code> w projekcie testowym; klucz service_role pozostaje wyłącznie po stronie serwera.</p></section>`;
    mountBackupPanel(root, confirmAdminAction);
    mountChannelStatus(root);
    root.querySelector('#admin-logout').onclick = async () => {
      await sharedSession.signOut();
      actor = null;
      login('Wylogowano.');
    };
    root.querySelector('#permission-preview-role').onchange = (event) => {
      previewRole = event.target.value;
      render();
    };
    const status = root.querySelector('#admin-status');
    status.textContent = message;
    if (message) status.scrollIntoView({ block: 'center' });
    const rpc = async (name, body, ok) => {
      try {
        await api.request(`rpc/${name}`, { method: 'POST', body });
        await render(ok);
      } catch (error) {
        showError(status, error);
      }
    };
    const selectedUsers = () =>
      [...root.querySelectorAll('[data-user-select]:checked')].map(
        (input) => input.dataset.userSelect,
      );
    const selectAll = root.querySelector('#select-all-users'),
      bulkRole = root.querySelector('#bulk-user-role'),
      applyBulk = root.querySelector('#apply-bulk-role'),
      deleteSelected = root.querySelector('#delete-selected-users'),
      selectedCount = root.querySelector('#selected-user-count');
    const syncSelection = () => {
      const ids = selectedUsers(),
        boxes = [...root.querySelectorAll('[data-user-select]:not(:disabled)')];
      if (selectedCount)
        selectedCount.textContent = ids.length
          ? `Zaznaczono: ${ids.length}`
          : 'Nie zaznaczono kont';
      if (applyBulk) applyBulk.disabled = !ids.length;
      if (deleteSelected) deleteSelected.disabled = !ids.length;
      if (selectAll) {
        selectAll.checked = boxes.length > 0 && boxes.every((input) => input.checked);
        selectAll.indeterminate = boxes.some((input) => input.checked) && !selectAll.checked;
      }
    };
    root
      .querySelectorAll('[data-user-select]')
      .forEach((input) => input.addEventListener('change', syncSelection));
    selectAll?.addEventListener('change', () => {
      root
        .querySelectorAll('[data-user-select]:not(:disabled)')
        .forEach((input) => (input.checked = selectAll.checked));
      syncSelection();
    });
    syncSelection();
    const bulkActions = root.querySelector('.admin-bulk-actions');
    const changeActive = async (active) => {
      const ids = selectedUsers();
      if (!ids.length) return;
      if (
        !(await confirmAdminAction(`${active ? 'Odblokować' : 'Zablokować'} ${ids.length} kont?`))
      )
        return;
      let changed = 0;
      const failures = [];
      for (const id of ids) {
        const user = data.users.find((entry) => entry.user_id === id);
        try {
          await api.request('rpc/mes2_admin_set_member', {
            method: 'POST',
            body: { p_user: id, p_role: user.role, p_active: active },
          });
          changed++;
        } catch (error) {
          failures.push(`${user.email || id}: ${error.message}`);
        }
      }
      await render(`Zmieniono status ${changed} kont. ${failures.join(' · ')}`);
    };
    for (const active of [false, true]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button';
      button.textContent = active ? 'Odblokuj zaznaczone' : 'Zablokuj zaznaczone';
      button.disabled = !selectedUsers().length;
      bulkActions.append(button);
      button.onclick = () => changeActive(active);
      root
        .querySelectorAll('[data-user-select], #select-all-users')
        .forEach((input) =>
          input.addEventListener('change', () => (button.disabled = !selectedUsers().length)),
        );
    }
    applyBulk?.addEventListener('click', async () => {
      const ids = selectedUsers(),
        role = bulkRole.value;
      if (!ids.length) {
        status.textContent = 'Zaznacz co najmniej jedno konto.';
        return;
      }
      if (
        !(await confirmAdminAction(
          `Zmienić rolę ${ids.length} zaznaczonym kontom na „${roleNames[role]}”? Ich indywidualne nadpisania uprawnień zostaną wyczyszczone.`,
        ))
      )
        return;
      let changed = 0;
      const failures = [];
      for (const id of ids) {
        const user = data.users.find((entry) => entry.user_id === id);
        try {
          await api.request('rpc/mes2_admin_set_member', {
            method: 'POST',
            body: { p_user: id, p_role: role, p_active: user.active },
          });
          changed++;
        } catch (error) {
          failures.push(`${user?.email || id}: ${error.message}`);
        }
      }
      await render(
        `Zmieniono rolę ${changed} kont.${failures.length ? ` Nie zmieniono ${failures.length}: ${failures.join(' · ')}` : ''}`,
      );
    });
    const deleteUsers = async (ids) => {
      try {
        const result = await api.invokeAdminUser({
          action: ids.length === 1 ? 'delete' : 'delete_many',
          ...(ids.length === 1 ? { userId: ids[0] } : { userIds: ids }),
        });
        const skipped = (result.skipped || []).length;
        await render(
          `Usunięto ${result.deleted} kont.${
            skipped
              ? ` Nie usunięto ${skipped}: ${result.skipped
                  .map((item) => {
                    const id = item.split(':')[0],
                      user = data.users.find((entry) => entry.user_id === id);
                    return `${user?.email || id} — ${item.slice(id.length + 1).trim()}`;
                  })
                  .join(' · ')}`
              : ''
          }`,
        );
      } catch (error) {
        showError(status, error);
      }
    };
    deleteSelected?.addEventListener('click', async () => {
      const ids = selectedUsers();
      if (!ids.length) return;
      if (
        !(await confirmAdminAction(
          `Usunąć ${ids.length} zaznaczonych kont testowych? Własne konto i ostatni administrator są chronione.`,
        ))
      )
        return;
      await deleteUsers(ids);
    });
    root.querySelectorAll('[data-delete-user]').forEach(
      (button) =>
        (button.onclick = async () => {
          const id = button.dataset.deleteUser,
            user = data.users.find((entry) => entry.user_id === id);
          if (
            !(await confirmAdminAction(
              `Usunąć konto ${user?.email || id}? Historia produkcji zostanie zachowana.`,
            ))
          )
            return;
          await deleteUsers([id]);
        }),
    );
    root.querySelectorAll('[data-role-default]').forEach(
      (input) =>
        (input.onchange = () =>
          rpc(
            'mes2_admin_set_role_permission',
            {
              p_role: input.dataset.roleDefault,
              p_permission_key: input.dataset.permissionKey,
              p_allowed: input.checked,
            },
            `Zapisano domyślne prawa roli: ${roleNames[input.dataset.roleDefault]}.`,
          )),
    );
    root.querySelectorAll('[data-save-user]').forEach(
      (button) =>
        (button.onclick = () => {
          const id = button.dataset.saveUser,
            role = root.querySelector(`[data-user-role="${CSS.escape(id)}"]`).value,
            user = data.users.find((u) => u.user_id === id);
          rpc(
            'mes2_admin_set_member',
            { p_user: id, p_role: role, p_active: user.active },
            'Zapisano rolę użytkownika.',
          );
        }),
    );
    root.querySelectorAll('[data-toggle-user]').forEach(
      (button) =>
        (button.onclick = () => {
          const id = button.dataset.toggleUser,
            user = data.users.find((u) => u.user_id === id),
            active = button.dataset.active === 'true';
          rpc(
            'mes2_admin_set_member',
            { p_user: id, p_role: user.role, p_active: active },
            active ? 'Odblokowano konto.' : 'Zablokowano konto.',
          );
        }),
    );
    root
      .querySelectorAll('[data-reset-permissions]')
      .forEach(
        (button) =>
          (button.onclick = () =>
            rpc(
              'mes2_admin_reset_permissions',
              { p_user: button.dataset.resetPermissions },
              'Przywrócono uprawnienia domyślne roli.',
            )),
      );
    root.querySelectorAll('[data-permission-user]').forEach(
      (input) =>
        (input.onchange = () =>
          rpc(
            'mes2_admin_set_permission',
            {
              p_user: input.dataset.permissionUser,
              p_permission_key: input.dataset.permissionKey,
              p_allowed: input.checked,
            },
            'Zapisano zmianę uprawnienia.',
          )),
    );
    root.querySelectorAll('[data-confirm-email]').forEach(
      (button) =>
        (button.onclick = async () => {
          const id = button.dataset.confirmEmail,
            user = data.users.find((u) => u.user_id === id);
          if (!(await confirmAdminAction(`Potwierdzić adres e-mail konta ${user.email}?`))) return;
          try {
            await api.invokeAdminUser({ action: 'confirm_email', userId: id });
            await render('Potwierdzono adres e-mail konta.');
          } catch (error) {
            showError(status, error);
          }
        }),
    );
    root.querySelectorAll('[data-set-password]').forEach(
      (button) =>
        (button.onclick = async () => {
          const id = button.dataset.setPassword,
            user = data.users.find((u) => u.user_id === id);
          const password = await promptAccountPassword(user.email || id);
          if (!password) return;
          try {
            await api.invokeAdminUser({ action: 'set_password', userId: id, password });
            status.textContent = 'Zmieniono hasło. Wiadomość e-mail nie została wysłana.';
          } catch (error) {
            showError(status, error);
          }
        }),
    );
    root.querySelectorAll('[data-reset-password]').forEach(
      (button) =>
        (button.onclick = async () => {
          if (!button.dataset.resetPassword) {
            status.textContent = 'Brak adresu e-mail dla tego konta.';
            return;
          }
          try {
            await api.sendPasswordReset(button.dataset.resetPassword);
            status.textContent = 'Wysłano wiadomość z linkiem do ustawienia nowego hasła.';
          } catch (error) {
            showError(status, error);
          }
        }),
    );
    const addForm = root.querySelector('#invite-user');
    addForm.elements.mode.onchange = () => {
      const direct = addForm.elements.mode.value === 'create';
      addForm.querySelector('[data-password-field]').hidden = !direct;
      addForm.querySelector('[data-password-field]').style.display = direct ? 'grid' : 'none';
      addForm.elements.password.disabled = !direct;
      addForm.elements.password.required = direct;
      addForm.querySelector('[data-create-submit]').textContent = direct
        ? 'Utwórz konto'
        : 'Wyślij zaproszenie';
    };
    addForm.onsubmit = async (event) => {
      event.preventDefault();
      const form = event.currentTarget,
        action = form.elements.mode.value;
      const button = form.querySelector('[data-create-submit]');
      button.disabled = true;
      try {
        await api.invokeAdminUser({
          action,
          email: form.elements.email.value,
          role: form.elements.role.value,
          ...(action === 'create' ? { password: form.elements.password.value } : {}),
        });
        form.elements.password.value = '';
        await render(
          action === 'create'
            ? 'Utworzono konto bez wysyłania e-maila.'
            : 'Dodano konto i wysłano zaproszenie e-mail.',
        );
      } catch (error) {
        showError(status, error);
      } finally {
        button.disabled = false;
      }
    };
  }
  if (actor?.role === 'admin') render();
  else
    root.innerHTML =
      '<section class="panel"><h2>Brak dostępu do administracji</h2><a href="#/">Wróć do panelu</a></section>';
}
