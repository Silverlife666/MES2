import { sharedSession } from './shared-session.js?v=mes2-48';

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const date = (v) => new Date(v).toLocaleString('pl-PL');

export async function mountClientPortalAdmin(root) {
  root.innerHTML = '<section class="panel">Wczytuję Panel Klienta…</section>';
  try {
    const data = await sharedSession.client.request('rpc/mes2_client_portal_admin_snapshot', {
      method: 'POST',
      body: {},
    });
    root.innerHTML = `<section class="panel client-portal-admin">
      <div class="online-section-head"><div><span class="online-kicker">ZARZĄDZANIE · DOSTĘP ZEWNĘTRZNY</span><h1>Panel Klienta</h1><p>Zapraszaj klientów, publikuj dokumenty i obsługuj przesłane projekty.</p></div><a class="button" href="./portal/" target="_blank" rel="noopener">Otwórz portal klienta</a></div>
      <p class="panel-note">Pliki trafiają do prywatnego zasobnika. Klienci widzą tylko opublikowane dokumenty przypisane do ich firmy lub wspólne.</p>
      <p data-portal-admin-status role="status" aria-live="polite"></p>
      <div class="client-portal-grid"><section class="panel"><h2>Zaproszenie klienta</h2><form data-portal-invite class="demo-form"><label>Firma<input name="company" required maxlength="180" autocomplete="organization"></label><label>Osoba kontaktowa<input name="contact" maxlength="180" autocomplete="name"></label><label>E-mail<input name="email" type="email" required autocomplete="email"></label><button class="button">Wyślij zaproszenie</button></form></section>
      <section class="panel"><h2>Opublikować dokument</h2><form data-portal-document class="demo-form"><label>Odbiorca<select name="company"><option value="">Wspólny dokument</option>${(
        data.companies || []
      )
        .filter((c) => c.active)
        .map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`)
        .join(
          '',
        )}</select></label><label>Nazwa dokumentu<input name="title" required maxlength="200"></label><label>Kategoria<select name="category"><option>PPWR</option><option>Certyfikat</option><option>Projekt</option><option>Inne</option></select></label><label>Plik<input name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.zip"></label><button class="button">Prześlij jako szkic</button></form></section></div>
      <section class="panel"><h2>Dokumenty</h2><div class="table-wrap"><table><thead><tr><th>Dokument</th><th>Firma</th><th>Dodano</th><th>Widoczność</th><th></th></tr></thead><tbody>${(data.documents || []).map((d) => `<tr><td><strong>${esc(d.title)}</strong><small>${esc(d.category)}</small></td><td>${esc((data.companies || []).find((c) => c.id === d.company_id)?.name || 'Wspólny')}</td><td>${esc(date(d.created_at))}</td><td><span class="status ${d.published ? 'on' : ''}">${d.published ? 'Opublikowany' : 'Wstrzymany'}</span></td><td><button class="button button-small" data-portal-publish="${esc(d.id)}" data-published="${!d.published}">${d.published ? 'Wstrzymaj' : 'Publikuj'}</button></td></tr>`).join('') || '<tr><td colspan="5">Brak dokumentów.</td></tr>'}</tbody></table></div></section>
      <section class="panel"><h2>Konta klientów</h2><div class="table-wrap"><table><thead><tr><th>Firma</th><th>Kontakt</th><th>E-mail do logowania</th><th>Status</th></tr></thead><tbody>${(data.accounts || []).map((a) => `<tr><td>${esc(a.company)}</td><td>${esc(a.contact_name || '—')}</td><td>${esc(a.email)}</td><td><span class="status ${a.active ? 'on' : ''}">${a.active ? 'Aktywne' : 'Wstrzymane'}</span></td></tr>`).join('') || '<tr><td colspan="4">Brak kont klientów.</td></tr>'}</tbody></table></div></section>
      <section class="panel"><h2>Projekty od klientów</h2><div class="table-wrap"><table><thead><tr><th>Klient</th><th>Projekt</th><th>Wysłano</th><th>Status</th><th>Uwagi dla klienta</th><th></th></tr></thead><tbody>${(data.projects || []).map((p) => `<tr><td>${esc(p.company)}<small>${esc(p.email)}</small></td><td><strong>${esc(p.title)}</strong><small>${esc(p.notes)}</small></td><td>${esc(date(p.created_at))}</td><td><select data-project-status="${esc(p.id)}">${['Nowy', 'W trakcie', 'Wymaga uwag', 'Zatwierdzony'].map((s) => `<option ${s === p.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td><td><input data-project-note="${esc(p.id)}" value="${esc(p.admin_note)}" maxlength="4000"></td><td><button class="button button-small" data-project-download="${esc(p.storage_path)}">Plik</button> <button class="button button-small" data-project-save="${esc(p.id)}">Zapisz</button></td></tr>`).join('') || '<tr><td colspan="6">Brak przesłanych projektów.</td></tr>'}</tbody></table></div></section>
    </section>`;
    const status = root.querySelector('[data-portal-admin-status]');
    root.querySelector('[data-portal-invite]').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const button = e.currentTarget.querySelector('button');
      button.disabled = true;
      try {
        await sharedSession.client.invokeClientPortalAdmin({
          action: 'invite',
          company: f.get('company'),
          contact: f.get('contact'),
          email: f.get('email'),
        });
        status.textContent = 'Wysłano zaproszenie. Konto przypisano do firmy.';
        e.currentTarget.reset();
      } catch (err) {
        status.textContent = err.message;
      } finally {
        button.disabled = false;
      }
    };
    root.querySelector('[data-portal-document]').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const file = f.get('file');
      const button = e.currentTarget.querySelector('button');
      button.disabled = true;
      try {
        const safe = file.name.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(-100) || 'dokument';
        const path = `documents/${crypto.randomUUID()}-${safe}`;
        await sharedSession.client.portalStorage(path, { blob: file });
        await sharedSession.client.request('rpc/mes2_client_portal_add_document', {
          method: 'POST',
          body: {
            p_company: f.get('company') || null,
            p_title: f.get('title'),
            p_category: f.get('category'),
            p_storage_path: path,
          },
        });
        status.textContent = 'Plik zapisany jako szkic. Opublikuj go z listy, gdy będzie gotowy.';
        await mountClientPortalAdmin(root);
      } catch (err) {
        status.textContent = err.message;
      } finally {
        if (button.isConnected) button.disabled = false;
      }
    };
    root.querySelectorAll('[data-portal-publish]').forEach(
      (button) =>
        (button.onclick = async () => {
          button.disabled = true;
          try {
            await sharedSession.client.request('rpc/mes2_client_portal_set_document', {
              method: 'POST',
              body: {
                p_id: button.dataset.portalPublish,
                p_published: button.dataset.published === 'true',
              },
            });
            await mountClientPortalAdmin(root);
          } catch (err) {
            status.textContent = err.message;
            button.disabled = false;
          }
        }),
    );
    root.querySelectorAll('[data-project-download]').forEach(
      (button) =>
        (button.onclick = async () => {
          button.disabled = true;
          try {
            const signed = await sharedSession.client.portalStorage(
              button.dataset.projectDownload,
              { signed: true },
            );
            window.open(signed, '_blank', 'noopener');
          } catch (err) {
            status.textContent = err.message;
          } finally {
            button.disabled = false;
          }
        }),
    );
    root.querySelectorAll('[data-project-save]').forEach(
      (button) =>
        (button.onclick = async () => {
          button.disabled = true;
          try {
            const id = button.dataset.projectSave;
            await sharedSession.client.request('rpc/mes2_client_portal_set_project_status', {
              method: 'POST',
              body: {
                p_id: id,
                p_status: root.querySelector(`[data-project-status="${CSS.escape(id)}"]`).value,
                p_note: root.querySelector(`[data-project-note="${CSS.escape(id)}"]`).value,
              },
            });
            status.textContent = 'Zapisano status projektu.';
          } catch (err) {
            status.textContent = err.message;
          } finally {
            button.disabled = false;
          }
        }),
    );
  } catch (error) {
    root.innerHTML = `<section class="panel empty-panel"><h1>Nie udało się otworzyć Panelu Klienta</h1><p>${esc(error.message)}</p></section>`;
  }
}
