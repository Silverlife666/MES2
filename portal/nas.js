// Ustawienia i status łącznika NAS w panelu administratora.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = (v) => (v ? new Date(v).toLocaleString('pl-PL') : '');
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function mountNas(parent, companies, request) {
  const section = document.createElement('section');
  section.className = 'card';
  section.style.marginTop = '16px';
  parent.append(section);
  let newToken = '';
  let message = '';

  async function draw() {
    let d;
    try { d = await request('rpc/mes2_test_nas_admin_snapshot'); }
    catch (err) { section.innerHTML = `<h2>Łącznik NAS</h2><p>${esc(err.message)}</p>`; return; }
    const names = Object.fromEntries(companies.map((c) => [c.id, c.name]));
    const connector = (t) => {
      if (!t.active) return 'Unieważniony';
      if (!t.last_seen_at) return 'Jeszcze się nie łączył';
      const online = Date.now() - new Date(t.last_seen_at).getTime() < 5 * 60000;
      return `${online ? 'Online' : 'Offline'} · ostatni kontakt ${date(t.last_seen_at)}`;
    };
    const check = (name, on, label) => `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="${name}" style="width:auto" ${on ? 'checked' : ''}>${label}</label>`;
    section.innerHTML = `<h2>Łącznik NAS</h2><p role="status">${esc(message)}</p>
      ${companies.filter((c) => c.active).map((c) => {
        const s = d.settings.find((x) => x.company_id === c.id) || {};
        return `<article class="item"><strong>${esc(c.name)}</strong><form data-nas-company="${esc(c.id)}"><label>Katalog firmy (np. Klient/Ritual)<input name="folder" required maxlength="300" value="${esc(s.folder)}"></label>${check('client_to_nas', s.client_to_nas, 'Pliki klienta na NAS (także wcześniejsze)')}${check('nas_to_client', s.nas_to_client, 'Dokumenty z NAS do portalu (jako szkice)')}<div><button>Zapisz ustawienia NAS</button></div></form></article>`;
      }).join('') || '<p class="empty">Najpierw dodaj firmę.</p>'}
      <article class="item"><strong>Tokeny łącznika</strong>
      ${newToken ? `<p>Skopiuj token teraz. Nie pokaże się ponownie i nie wysyłaj go na czacie.</p><input readonly value="${esc(newToken)}" data-nas-new>` : ''}
      ${d.tokens.map((t) => `<p>${esc(t.name)} · ${esc(connector(t))} ${t.active ? `<button type="button" class="secondary" data-nas-revoke="${esc(t.id)}">Unieważnij</button>` : ''}</p>`).join('')}
      <form data-nas-token><label>Nazwa urządzenia<input name="name" required maxlength="100" placeholder="Laptop testowy"></label><div><button>Utwórz token</button></div></form></article>
      <article class="item"><strong>Ostatnie pliki</strong>
      ${d.files.slice(0, 20).map((f) => `<p>${esc(names[f.company_id] || '')} · ${f.direction === 'to_nas' ? 'na NAS' : 'do portalu'} · ${esc(f.source_key)} · <b>${esc(f.status)}</b> · ${esc(date(f.updated_at))}${f.error ? `<br><small>${esc(f.error)}${f.next_attempt_at ? ` · ponowienie ${esc(date(f.next_attempt_at))}` : ''}</small>` : ''}</p>`).join('') || '<p class="empty">Brak zsynchronizowanych plików.</p>'}
      <div class="actions"><button type="button" class="secondary" data-nas-refresh>Odśwież status</button></div></article>`;

    const run = (button, action) => async (event) => {
      event.preventDefault();
      button.disabled = true;
      try { await action(); await draw(); }
      catch (err) { section.querySelector('[role=status]').textContent = err.message; button.disabled = false; }
    };
    section.querySelectorAll('[data-nas-company]').forEach((form) => {
      form.onsubmit = run(form.querySelector('button'), async () => {
        const f = new FormData(form);
        const folder = String(f.get('folder')).trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
        await request('rpc/mes2_test_nas_save_settings', { p_company: form.dataset.nasCompany, p_folder: folder, p_client_to_nas: f.has('client_to_nas'), p_nas_to_client: f.has('nas_to_client') });
        message = 'Zapisano ustawienia NAS.';
      });
    });
    const tokenForm = section.querySelector('[data-nas-token]');
    tokenForm.onsubmit = run(tokenForm.querySelector('button'), async () => {
      const token = hex(crypto.getRandomValues(new Uint8Array(32)));
      const hash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
      await request('rpc/mes2_test_nas_create_token', { p_name: new FormData(tokenForm).get('name'), p_token_hash: hash });
      newToken = token;
      message = 'Utworzono token.';
    });
    section.querySelectorAll('[data-nas-revoke]').forEach((b) => {
      b.onclick = run(b, async () => { await request('rpc/mes2_test_nas_revoke_token', { p_id: b.dataset.nasRevoke }); newToken = ''; message = 'Token unieważniony.'; });
    });
    const refresh = section.querySelector('[data-nas-refresh]');
    refresh.onclick = run(refresh, async () => { message = ''; });
  }
  await draw();
}
