import { portalProject } from './config.js';

const app = document.querySelector('#app');
const status = document.querySelector('#status');
const logout = document.querySelector('#logout');
const key = 'emburn-client-portal-session';
let session = null;
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = (value) => new Date(value).toLocaleString('pl-PL');
const base = portalProject.url;
function signedStorageUrl(value) {
  if (/^https?:\/\//i.test(value)) return value;
  const path = value.startsWith('/storage/v1/') ? value : `/storage/v1${value.startsWith('/') ? '' : '/'}${value}`;
  return base + path;
}

function save(data) {
  session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: Date.now() + Number(data.expires_in || 3600) * 1000, user: data.user };
  sessionStorage.setItem(key, JSON.stringify(session));
}
async function ensureSession() {
  if (!session) session = JSON.parse(sessionStorage.getItem(key) || 'null');
  if (!session) throw new Error('Zaloguj się do portalu.');
  if (session.expires_at > Date.now() + 60000) return;
  const response = await fetch(`${base}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: portalProject.publicKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }) });
  if (!response.ok) { signOut(); throw new Error('Sesja wygasła. Zaloguj się ponownie.'); }
  save(await response.json());
}
async function api(resource, { method = 'POST', body } = {}) {
  await ensureSession();
  const response = await fetch(`${base}/rest/v1/${resource}`, { method, headers: { apikey: portalProject.publicKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await response.text();
  if (!response.ok) { let detail = ''; try { detail = JSON.parse(text).message || ''; } catch {} throw new Error(detail || `Nie udało się pobrać danych (${response.status}).`); }
  return text ? JSON.parse(text) : null;
}
async function storage(path, { file, signed = false } = {}) {
  await ensureSession();
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  const endpoint = signed ? `${base}/storage/v1/object/sign/portal-private/${encoded}` : `${base}/storage/v1/object/portal-private/${encoded}`;
  const response = await fetch(endpoint, { method: signed ? 'POST' : 'POST', headers: { apikey: portalProject.publicKey, Authorization: `Bearer ${session.access_token}`, ...(signed ? { 'Content-Type': 'application/json' } : { 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' }) }, body: signed ? JSON.stringify({ expiresIn: 60 }) : file });
  if (!response.ok) throw new Error(signed ? 'Nie udało się przygotować bezpiecznego pobrania.' : `Nie udało się wysłać pliku (${response.status}).`);
  return signed ? (await response.json()).signedURL : null;
}
function signOut() { session = null; sessionStorage.removeItem(key); logout.hidden = true; showLogin(); }
function showLogin(message = '') {
  app.innerHTML = `<div class="card"><p class="kicker">DOSTĘP DO DOKUMENTÓW FIRMOWYCH</p><h1>Zaloguj się</h1><p>Dokumenty są dostępne po zalogowaniu na konto przypisane do Twojej firmy.</p><form id="login"><label>E-mail<input name="email" type="email" required autocomplete="username"></label><label>Hasło<input name="password" type="password" required autocomplete="current-password"></label><button>Zaloguj się</button></form><form id="recover" style="margin-top:12px"><label>Nie pamiętasz hasła? Podaj e-mail, a wyślemy link do jego ustawienia.<input name="email" type="email" required autocomplete="email"></label><button class="secondary">Wyślij link do ustawienia hasła</button></form><p id="status" role="status">${escapeHtml(message)}</p></div>`;
  app.querySelector('#login').onsubmit = async (event) => {
    event.preventDefault(); const f = new FormData(event.currentTarget); const button = event.currentTarget.querySelector('button'); button.disabled = true;
    try {
      const response = await fetch(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: portalProject.publicKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: f.get('email'), password: f.get('password') }) });
      if (!response.ok) throw new Error('Nie udało się zalogować. Sprawdź e-mail i hasło.');
      save(await response.json()); await renderPortal();
    } catch (error) { const message = app.querySelector('#status'); if (message) message.textContent = error.message; }
    finally { if (button.isConnected) button.disabled = false; }
  };
  app.querySelector('#recover').onsubmit = async (event) => {
    event.preventDefault(); const f = new FormData(event.currentTarget); const button = event.currentTarget.querySelector('button'); button.disabled = true;
    try {
      const redirectTo = `${location.origin}${location.pathname}`;
      const response = await fetch(`${base}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, { method: 'POST', headers: { apikey: portalProject.publicKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: f.get('email') }) });
      if (!response.ok) throw new Error('Nie udało się wysłać wiadomości. Sprawdź adres i spróbuj ponownie.');
      app.querySelector('#status').textContent = 'Jeśli konto istnieje, wysłaliśmy link do ustawienia hasła.';
    } catch (error) { app.querySelector('#status').textContent = error.message; }
    finally { button.disabled = false; }
  };
}
function showPasswordSetup() {
  app.innerHTML = `<div class="card"><p class="kicker">EMBURN · STREFA KLIENTA</p><h1>Ustaw hasło</h1><p>Utwórz hasło do swojego konta klienta.</p><form id="set-password"><label>Nowe hasło<input name="password" type="password" minlength="8" required autocomplete="new-password"></label><label>Powtórz hasło<input name="repeat" type="password" minlength="8" required autocomplete="new-password"></label><button>Zapisz hasło</button></form><p id="status" role="status"></p></div>`;
  app.querySelector('#set-password').onsubmit = async (event) => {
    event.preventDefault(); const form = event.currentTarget; const f = new FormData(form); const button = form.querySelector('button');
    if (f.get('password') !== f.get('repeat')) { app.querySelector('#status').textContent = 'Hasła nie są takie same.'; return; }
    button.disabled = true;
    try {
      const response = await fetch(`${base}/auth/v1/user`, { method: 'PUT', headers: { apikey: portalProject.publicKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: f.get('password') }) });
      if (!response.ok) throw new Error('Link wygasł lub został już użyty. Wyślij nowy link z ekranu logowania.');
      const user = await response.json(); save({ ...session, expires_in: Math.max(0, Math.floor((session.expires_at - Date.now()) / 1000)), user });
      await renderPortal();
    } catch (error) { app.querySelector('#status').textContent = error.message; }
    finally { if (button.isConnected) button.disabled = false; }
  };
}
async function renderPortal() {
  try {
    const [documents, projects] = await Promise.all([api('rpc/mes2_test_client_portal_documents'), api('rpc/mes2_test_client_portal_projects')]);
    logout.hidden = false;
    app.innerHTML = `<div class="card"><p class="kicker">EMBURN · STREFA KLIENTA</p><h1>Dokumenty i projekty</h1><p>Widzisz dokumenty udostępnione Twojej firmie. Pobrania są tworzone na krótki czas.</p></div><div class="grid"><section class="card"><h2>Udostępnione dokumenty</h2><div>${(documents || []).map((d) => `<article class="item"><strong>${escapeHtml(d.title)}</strong><small>${escapeHtml(d.category)} · ${escapeHtml(date(d.created_at))}</small><div class="actions"><button class="secondary" data-download="${escapeHtml(d.storage_path)}">Pobierz</button></div></article>`).join('') || '<p class="empty">Nie udostępniono jeszcze dokumentów.</p>'}</div></section><section class="card"><h2>Prześlij projekt</h2><p>Możesz wysłać plik do sprawdzenia. Status zobaczysz poniżej.</p><form id="project-form"><label>Nazwa projektu<input name="title" required maxlength="200"></label><label>Opis / uwagi<textarea name="notes" maxlength="4000"></textarea></label><label>Plik projektu<input name="file" type="file" required></label><button>Wyślij projekt</button></form></section></div><section class="card" style="margin-top:16px"><h2>Moje projekty</h2>${(projects || []).map((p) => `<article class="item"><strong>${escapeHtml(p.title)} · ${escapeHtml(p.status)}</strong><small>${escapeHtml(date(p.created_at))}</small><p>${escapeHtml(p.notes)}</p>${p.admin_note ? `<p><b>Odpowiedź Emburn:</b> ${escapeHtml(p.admin_note)}</p>` : ''}<div class="actions"><button class="secondary" data-project-download="${escapeHtml(p.storage_path)}">Pobierz mój plik</button></div></article>`).join('') || '<p class="empty">Nie wysłano jeszcze projektów.</p>'}</section>`;
    app.querySelectorAll('[data-download],[data-project-download]').forEach((button) => button.onclick = async () => {
      button.disabled = true;
      try { const signed = await storage(button.dataset.download || button.dataset.projectDownload, { signed: true }); window.location.assign(signedStorageUrl(signed)); }
      catch (error) { alert(error.message); } finally { button.disabled = false; }
    });
    app.querySelector('#project-form').onsubmit = async (event) => {
      event.preventDefault(); const f = new FormData(event.currentTarget); const file = f.get('file'); const button = event.currentTarget.querySelector('button'); button.disabled = true;
      try {
        const path = `projects/${session.user.id}/${crypto.randomUUID()}-${file.name.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(-100) || 'projekt'}`;
        await storage(path, { file });
        await api('rpc/mes2_test_client_portal_submit_project', { body: { p_title: f.get('title'), p_notes: f.get('notes'), p_storage_path: path } });
        await renderPortal();
      } catch (error) { alert(error.message); } finally { if (button.isConnected) button.disabled = false; }
    };
  } catch (error) {
    signOut();
    const message = app.querySelector('#status'); if (message) message.textContent = error.message;
    else { showLogin(); const target = app.querySelector('#status'); if (target) target.textContent = error.message; }
  }
}
logout.onclick = signOut;
const authParams = new URLSearchParams(location.hash.slice(1));
if (authParams.has('access_token') && authParams.has('refresh_token')) {
  save({ access_token: authParams.get('access_token'), refresh_token: authParams.get('refresh_token'), expires_in: authParams.get('expires_in') || 3600, user: {} });
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  showPasswordSetup();
} else if (authParams.has('error')) {
  const reason = authParams.get('error_code') === 'otp_expired'
    ? 'Link zaproszenia wygasł lub został już użyty. Podaj e-mail niżej, aby wysłać link do ustawienia hasła.'
    : 'Nie udało się potwierdzić linku. Spróbuj wysłać nowy link do ustawienia hasła.';
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  showLogin(reason);
} else {
  showLogin();
  if (sessionStorage.getItem(key)) void renderPortal();
}
