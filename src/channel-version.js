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
        const apkVersion = String(release.androidPackage?.version || '—').trim();
        badge.textContent = `Android · APK ${apkVersion} / web ${version}`;
        badge.title = 'APK jest instalowane osobno. Interfejs web aktualizuje się przez internet.';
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
