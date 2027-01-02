export function installChannelVersion() {
  const badge = document.querySelector('#channel-version');
  if (!badge) return;

  const params = new URLSearchParams(location.search);
  const shellVersion = params.get('shellVersion');
  const shell = params.get('mesClient');
  const android = /EmburnMES2-Android\//.test(navigator.userAgent);
  const pwa =
    navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

  fetch(new URL('release.json', document.baseURI), { cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error('Nie udało się odczytać wersji MES.');
      return response.json();
    })
    .then((release) => {
      const version = String(release.version || '').trim();
      if (!version) throw new Error('Brak numeru wersji MES.');

      if (shell === 'windows' && shellVersion) {
        badge.textContent = `PC 2.0 · ${shellVersion}`;
        badge.title = 'Wersja aplikacji MES 2.0 dla Windows';
      } else if (android) {
        const apkVersion = /\bEmburnAPK\/(\d+\.\d+\.\d+)\b/.exec(navigator.userAgent)?.[1];
        const available = release.androidPackage?.version;
        badge.textContent = apkVersion
          ? `Android · APK ${apkVersion} / web ${version}`
          : `Android · web ${version}`;
        badge.title = [
          apkVersion
            ? 'Zainstalowane APK: ' + apkVersion
            : 'Wersję APK sprawdzisz w ustawieniach Androida.',
          available ? 'Wydanie na serwerze: ' + available : '',
        ].join(' ');
      } else if (pwa) {
        badge.textContent = `PWA · ${version}`;
        badge.title = 'Wersja interfejsu MES dla iPhone';
      } else {
        badge.textContent = `Web · ${version}`;
        badge.title = 'Wersja MES dostępna w przeglądarce';
      }
    })
    .catch(() => {
      badge.textContent = 'Wersja niedostępna';
      badge.title = 'Nie udało się odczytać numeru wersji';
    });
}
