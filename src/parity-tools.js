import { sharedSession } from './shared-session.js?v=mes2-43';
const rpc = (name, body = {}) =>
  sharedSession.client.request('rpc/' + name, { method: 'POST', body });
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
function download(name, data) {
  const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    ),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function installInbox() {
  const box = document.querySelector('#schedule-inbox');
  if (!box) return;
  let busy = false;
  let status = box.querySelector('[data-inbox-status]');
  if (!status) {
    status = document.createElement('p');
    status.dataset.inboxStatus = '';
    status.className = 'inbox-status';
    status.setAttribute('role', 'status');
    box.querySelector('.inbox-panel')?.append(status);
  }
  const refresh = async (read = false) => {
    if (!sharedSession.member) {
      box.hidden = true;
      return;
    }
    if (busy) return;
    busy = true;
    try {
      const rows = await rpc('mes2_inbox', { p_read: read });
      box.hidden = false;
      status.textContent = '';
      box.querySelector('summary').textContent =
        'Powiadomienia (' + rows.filter((x) => !x.read_at).length + ')';
      box.querySelector('[data-inbox-list]').innerHTML =
        rows
          .map(
            (x) =>
              `<div class="inbox-item ${x.read_at ? '' : 'unread'}"><div class="inbox-item-message">${esc(x.message)}</div><small>${esc(new Date(x.created_at).toLocaleString('pl-PL'))}</small><div class="inbox-item-actions">${x.read_at ? '' : `<button type="button" class="button" data-inbox-row-read="${esc(x.id)}">Oznacz przeczytane</button>`}<button type="button" class="button danger" data-inbox-row-delete="${esc(x.id)}">Usuń</button></div></div>`,
          )
          .join('') || '<p>Brak powiadomień.</p>';
    } catch (error) {
      box.hidden = false;
      status.textContent =
        'Nie udało się pobrać powiadomień: ' + (error?.message || 'spróbuj ponownie.');
    } finally {
      busy = false;
    }
  };
  const act = async (action, id = null) => {
    if (busy) return;
    busy = true;
    status.textContent = '';
    try {
      await rpc('mes2_inbox_action', { p_action: action, p_id: id });
    } catch (error) {
      status.textContent =
        'Nie udało się wykonać operacji: ' + (error?.message || 'spróbuj ponownie.');
    } finally {
      busy = false;
      await refresh();
    }
  };
  box.querySelector('[data-inbox-read]').onclick = () => act('read_all');
  box.querySelector('[data-inbox-delete-read]').onclick = () => {
    if (confirm('Usunąć wszystkie przeczytane powiadomienia?')) act('delete_read');
  };
  box.querySelector('[data-inbox-list]').addEventListener('click', (event) => {
    const read = event.target.closest('[data-inbox-row-read]'),
      remove = event.target.closest('[data-inbox-row-delete]');
    if (read) act('read', read.dataset.inboxRowRead);
    else if (remove) act('delete', remove.dataset.inboxRowDelete);
  });
  document.addEventListener('click', (event) => {
    if (box.open && !box.contains(event.target)) box.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && box.open) {
      box.open = false;
      box.querySelector('summary').focus();
    }
  });

  window.addEventListener('mes2-session-ended', () => {
    box.hidden = true;
    box.open = false;
  });
  window.addEventListener('hashchange', () => refresh());
  setInterval(() => {
    if (!document.hidden) refresh();
  }, 60000);
  refresh();
  return refresh;
}
export async function mountBackupPanel(root, confirmAction) {
  const panel = document.createElement('section');
  panel.className = 'panel';
  panel.innerHTML =
    '<h2>Kopie produkcji · etapy 1–3</h2><p>Automatyczna kopia codziennie o 02:15 UTC. Przywracanie uzupełnia brakujące rekordy i zachowuje istniejące.</p><button class="button" data-create>Utwórz kopię</button> <select data-backups aria-label="Kopia zapasowa"></select> <button class="button" data-download>Pobierz</button> <button class="button" data-restore>Przywróć brakujące</button><p data-result role="status"></p>';
  root.append(panel);
  const list = panel.querySelector('[data-backups]'),
    status = panel.querySelector('[data-result]');
  const load = async () => {
    const rows = await rpc('mes2_backup_list');
    list.innerHTML = rows
      .map(
        (x) =>
          '<option value="' +
          esc(x.id) +
          '">' +
          esc(new Date(x.created_at).toLocaleString('pl-PL')) +
          '</option>',
      )
      .join('');
  };
  const act = async (fn) => {
    try {
      status.textContent = 'Przetwarzanie…';
      await fn();
    } catch (e) {
      status.textContent = e.message;
    }
  };
  panel.querySelector('[data-create]').onclick = () =>
    act(async () => {
      await rpc('mes2_backup_action', { p_action: 'create', p_id: null });
      await load();
      status.textContent = 'Utworzono kopię.';
    });
  panel.querySelector('[data-download]').onclick = () =>
    act(async () => {
      if (!list.value) throw Error('Wybierz kopię.');
      download(
        'mes-produkcja-' + list.value + '.json',
        await rpc('mes2_backup_action', { p_action: 'download', p_id: list.value }),
      );
      status.textContent = 'Pobrano kopię.';
    });
  panel.querySelector('[data-restore]').onclick = () =>
    act(async () => {
      if (!list.value) throw Error('Wybierz kopię.');
      if (
        !(await confirmAction(
          'Uzupełnić brakujące rekordy z kopii? Istniejące rekordy pozostaną bez zmian.',
        ))
      ) {
        status.textContent = 'Anulowano.';
        return;
      }
      const result = await rpc('mes2_backup_action', {
        p_action: 'restore_missing',
        p_id: list.value,
      });
      await load();
      status.textContent =
        'Przywrócono brakujące rekordy: ' + Object.values(result).reduce((a, b) => a + b, 0);
    });
  await act(load);
  status.textContent = '';
}
