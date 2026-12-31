const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const manifestBase = new URL('https://silverlife666.github.io/MES2/');

async function getJson(name) {
  const response = await fetch(new URL(name, manifestBase), { cache: 'no-store' });
  if (!response.ok) throw new Error(`Nie udało się odczytać ${name}.`);
  return response.json();
}

function row(channel, version, delivery, status) {
  return `<tr><td><strong>${esc(channel)}</strong></td><td>${esc(version || '—')}</td><td>${esc(delivery)}</td><td><span class="status ${status.ok ? 'on' : ''}">${esc(status.label)}</span></td></tr>`;
}

export function mountChannelStatus(root) {
  const body = root.querySelector('[data-channel-status]');
  const checkedAt = root.querySelector('[data-channel-checked]');
  const refresh = async () => {
    body.innerHTML = '<tr><td colspan="4">Sprawdzam manifesty kanałów…</td></tr>';
    try {
      const [release, desktop] = await Promise.all([
        getJson('release.json'),
        getJson('desktop3-release.json'),
      ]);
      const validPackage = (item) =>
        Boolean(
          item?.version &&
            item?.path &&
            /^[a-f0-9]{64}$/i.test(String(item.sha256 || '')) &&
            Number(item.size) > 0,
        );
      const windowsOk = validPackage(release.windowsPackage),
        androidOk = validPackage(release.androidPackage),
        desktopOk = Boolean(
          desktop.version && desktop.path && /^[a-f0-9]{64}$/i.test(String(desktop.sha256 || '')),
        );
      const rows = [
        row('Web · GitHub', release.version, 'Odświeżenie interfejsu online', {
          ok: Boolean(release.version),
          label: release.version ? 'Wydanie w manifeście' : 'Brak wersji',
        }),
        row('PWA · iPhone', release.version, 'Ta sama wersja web; aktualizacja przez PWA', {
          ok: Boolean(release.version),
          label: release.version ? 'Wydanie w manifeście' : 'Brak wersji',
        }),
        row(
          'PC 2.0',
          release.windowsPackage?.version,
          'Przycisk aktualizacji · prywatny Supabase',
          {
            ok: windowsOk,
            label: windowsOk
              ? 'Wydanie opisane; plik prywatny do potwierdzenia'
              : 'Brak poprawnej paczki',
          },
        ),
        row('PC 3.0', desktop.version, 'Przycisk aktualizacji · GitHub Pages', {
          ok: desktopOk,
          label: desktopOk ? 'Paczka wpisana w manifeście' : 'Brak poprawnej paczki',
        }),
        row(
          'Android',
          release.androidPackage?.version
            ? `${release.androidPackage.version} · kod ${release.androidPackage.versionCode || release.androidVersionCode || '—'}`
            : '',
          `APK pobierany osobno · interfejs web ${release.version || '—'}`,
          {
            ok: androidOk,
            label: androidOk
              ? 'Wydanie opisane; plik prywatny do potwierdzenia'
              : 'Brak poprawnej paczki',
          },
        ),
      ];
      body.innerHTML = rows.join('');
      checkedAt.textContent = `Odczytano: ${new Date().toLocaleString('pl-PL')}. Status potwierdza wpis w manifeście; pliki w prywatnym Supabase wymagają osobnego sprawdzenia pobrania.`;
    } catch (error) {
      body.innerHTML = `<tr><td colspan="4" role="alert">${esc(error.message || 'Nie udało się odczytać manifestów kanałów.')}</td></tr>`;
      checkedAt.textContent = 'Nie potwierdzono statusu kanałów.';
    }
  };
  root.querySelector('[data-channel-refresh]').addEventListener('click', refresh);
  void refresh();
}
