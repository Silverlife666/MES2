const IMPORT_VERSION = 'mes2-60';
const CACHE = 'emburn-mes-shell-mes2-60';
const BASE = new URL('./', self.location.href);
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'styles.css',
  'dashboard.css',
  'mobile-shell.css',
  'office.css',
  'office-status.css',
  'icons/mes-192.png',
  'icons/mes-512.png',
  'icons/modern/bobina.png',
  'icons/modern/pakowanie.png',
  'icons/modern/klejenie.png',
  'icons/modern/harmonogram.svg',
  'icons/modern/dostawy.svg',
  'icons/modern/magazyn.svg',
  'icons/modern/karta.svg',
  'icons/modern/atm.png',
  'icons/modern/packing-list.svg',
  'icons/modern/zamowienia.svg',
  'icons/modern/tds.svg',
  'icons/modern/ppwr.svg',
  'icons/modern/e-order.svg',
  'icons/modern/box-paleta.svg',
  'icons/modern/calc-swm.png',
  'icons/modern/zapotrzebowanie.svg',
  'src/task-scope.js',
  'src/task-dates.js',
  'src/modern.js',
  'src/admin-online.js',
  'src/atm.js',
  'src/auth-production.js',
  'src/channel-version.js',
  'src/auto-refresh.js',
  'src/bobina-entry-editor.js',
  'src/bobina-export.js',
  'src/bobina-online-calcs.js',
  'src/bobina-online-reports.js',
  'src/bobina-shift-table.js',
  'src/bobina-online-shifts.js',
  'src/bobina-online-stock.js',
  'src/bobina-history-status.js',
  'src/production-responsive.js',
  'src/bobina-online.js',
  'src/bobina-paper-select.js',
  'src/bobina-report-layouts.js',
  'src/bobina-reports.js',
  'src/bobina-settings-json.js',
  'src/bobina-shifts.js',
  'src/bobina-stock.js',
  'src/bobina-summary.js',
  'src/dostawy.js',
  'src/hala.js',
  'src/harmonogram.js',
  'src/karta.js',
  'src/klejenie.js',
  'src/module-heading.js',
  'src/module-permissions.js',
  'src/modules.js',
  'src/packing-exports.js',
  'src/packing-list.js',
  'src/pakowanie.js',
  'src/parity-tools.js',
  'src/ppwr-store.js',
  'src/ppwr.js',
  'src/production-project.js',
  'src/push-settings.js',
  'src/releases.js',
  'src/shared-document-store.js',
  'src/shared-session.js',
  'src/tds.js',
  'src/zamowienia.js',
  'vendor/jspdf-3.0.3.min.js',
  'vendor/pdfmake-0.2.7.min.js',
  'vendor/pdfmake-vfs-0.2.7.js',
  'vendor/xlsx-0.20.3.min.js',
];
SHELL.push(
  'src/login-accounts.js',
  'src/member-label.js',
  'src/tool-modules.js',
  'src/tool-views/e-order.js',
  'src/tool-views/e-order.css',
  'src/tool-views/box-paleta.js',
  'src/tool-views/box-paleta.css',
  'src/tool-views/download.js',
);
SHELL.push(
  'src/main.js',
  'src/error-feedback.js',
  'src/workspace-model.js',
  'src/workspace-modules.js',
);
self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          SHELL.map(
            (p) =>
              new URL(
                p.startsWith('src/') && p.endsWith('.js') ? p + '?v=' + IMPORT_VERSION : p,
                BASE,
              ).href,
          ),
        ),
      ),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('emburn-mes-shell-') && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('message', (event) => {
  if (event.data?.type === 'ACTIVATE') void self.skipWaiting();
});
self.addEventListener('fetch', (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== BASE.origin || !url.pathname.startsWith(BASE.pathname))
    return;
  const file = url.pathname.slice(BASE.pathname.length);
  if (req.mode !== 'navigate' && !/\.(?:js|css|html|png|svg|ttf|webmanifest)$/.test(file)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(req, { cache: 'no-store' });
        if (response.ok) await cache.put(req, response.clone());
        return response;
      } catch {
        return (
          (await cache.match(req, { ignoreSearch: true })) ||
          (req.mode === 'navigate' ? await cache.match(new URL('index.html', BASE).href) : null) ||
          Response.error()
        );
      }
    })(),
  );
});
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data?.json() || {};
  } catch {}
  event.waitUntil(
    self.registration.showNotification('Emburn MES', {
      body: data.message || 'Nowe powiadomienie w MES.',
      icon: new URL('icons/mes-192.png', BASE).href,
      tag: data.tag || 'mes-inbox',
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(BASE.href));
});
