import { warnOptional } from './error-feedback.js?v=mes2-59';
import { sharedSession } from './shared-session.js?v=mes2-59';
const CURRENT = '2.0.59';
export function installReleaseNotice() {
  const base = new URL('../', import.meta.url);
  let busy = false,
    shown = '',
    nativeShown = false;
  async function check() {
    if (busy || !navigator.onLine) return;
    busy = true;
    try {
      const response = await fetch(new URL('release.json', base), { cache: 'no-store' });
      if (!response.ok) return;
      const release = await response.json();
      const android = /EmburnMES2-Android\/(\d+)/.exec(navigator.userAgent);
      const params = new URLSearchParams(location.search);
      const windows = params.get('mesClient') === 'windows' ? params.get('shellVersion') : null;
      const versionParts = (v) =>
        String(v || '')
          .split('.')
          .map(Number);
      const newer = (a, b) => {
        const x = versionParts(a),
          y = versionParts(b);
        for (let i = 0; i < Math.max(x.length, y.length); i++) {
          if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
        }
        return false;
      };
      if (android && globalThis.MesUpdates && sharedSession.member)
        void sharedSession.client
          .checkAndroidUpdate()
          .catch(() => warnOptional('Nie udało się zakończyć pomocniczej operacji.'));
      const native =
        android && Number(release.androidVersionCode) > Number(android[1])
          ? 'android'
          : windows && newer(release.windowsVersion, windows)
            ? 'windows'
            : '';
      if (native && !nativeShown && !(android && globalThis.MesUpdates)) {
        nativeShown = true;
        const box = document.createElement('section');
        box.className = 'release-notice';
        box.setAttribute('role', 'status');
        const title = document.createElement('strong');
        title.textContent =
          'Dostępna aktualizacja aplikacji ' + (native === 'android' ? 'Android' : 'Windows');
        box.append(title);
        const url = release[native + 'Download'];
        if (typeof url === 'string' && url.startsWith('https://')) {
          const link = document.createElement('a');
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener';
          link.className = 'button';
          link.textContent = 'Pobierz instalator';
          box.append(link);
        } else {
          const note = document.createElement('p');
          note.textContent = 'Poproś administratora o instalator z firmowego NAS.';
          box.append(note);
        }
        const close = document.createElement('button');
        close.type = 'button';
        close.textContent = 'Później';
        close.onclick = () => box.remove();
        box.append(close);
        document.body.append(box);
      }
      if (!release.version || release.version === CURRENT || shown === release.version) return;
      shown = release.version;
      const box = document.createElement('section');
      box.className = 'release-notice';
      box.setAttribute('role', 'status');
      const title = document.createElement('strong');
      title.textContent = 'Dostępna aktualizacja · ' + release.version;
      const notes = document.createElement('p');
      notes.textContent = (release.notes || []).join(' ');
      const later = document.createElement('button');
      later.type = 'button';
      later.textContent = 'Później';
      later.onclick = () => box.remove();
      const update = document.createElement('button');
      update.type = 'button';
      update.className = 'button';
      update.textContent = 'Odśwież aplikację';
      update.onclick = async () => {
        if (!confirm('Odświeżyć aplikację? Zapisz najpierw otwarte formularze.')) return;
        update.disabled = true;
        update.textContent = 'Aktywuję aktualizację…';
        try {
          const reg = await navigator.serviceWorker?.getRegistration(base.href);
          if (reg) await reg.update();
          if (reg?.waiting && navigator.serviceWorker) {
            await new Promise((resolve) => {
              let finished = false;
              const finish = () => {
                if (finished) return;
                finished = true;
                clearTimeout(timer);
                navigator.serviceWorker.removeEventListener('controllerchange', finish);
                resolve();
              };
              const timer = setTimeout(finish, 10000);
              navigator.serviceWorker.addEventListener('controllerchange', finish, { once: true });
              reg.waiting.postMessage({ type: 'ACTIVATE' });
            });
          }
        } catch {
          warnOptional('Nie udało się potwierdzić aktywacji aktualizacji.');
        }
        location.reload();
      };
      box.append(title, notes, later, update);
      document.body.append(box);
    } catch {
      /* Kolejna próba po odzyskaniu połączenia. */
    } finally {
      busy = false;
    }
  }
  if (!document.documentElement.classList.contains('desktop-host') && 'serviceWorker' in navigator)
    navigator.serviceWorker
      .register(new URL('sw.js', base), { scope: base.pathname })
      .catch(() => warnOptional('Nie udało się zakończyć pomocniczej operacji.'));
  addEventListener('mes2-session-started', check);
  addEventListener('online', check);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void check();
  });
  setInterval(check, 300000);
  void check();
}
