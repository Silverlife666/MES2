(() => {
  if (window.__mesNativePushInstalled || !window.MesPush) return;
  if (location.origin !== 'https://silverlife666.github.io' || !location.pathname.startsWith('/MES2/')) return;
  window.__mesNativePushInstalled = true;
  let publicKey = '';
  import(new URL('./src/production-project.js', location.href).href)
    .then(({productionProject}) => {
      if (productionProject.url === 'https://hjadatjvyrjexgmicggi.supabase.co')
        publicKey = productionProject.publicKey;
    }).catch(() => {});
  function syncSession() {
    if (!publicKey) return;
    try {
      const session = JSON.parse(sessionStorage.getItem('mes2-auth-hjadatjvyrjexgmicggi.supabase.co') || 'null');
      if (session?.accessToken) MesPush.attach(session.accessToken, publicKey);
    } catch {}
  }
  function refresh() {
    syncSession();
    const host = document.querySelector('#push-settings');
    const button = host?.querySelector('button');
    const status = host?.querySelector('[role=status]');
    if (button && status) {
      const state = MesPush.state();
      const label = state === 'enabled' ? 'Wyłącz powiadomienia push' : 'Włącz powiadomienia push';
      const message = state === 'unavailable' ? 'Konfiguracja Firebase jest niedostępna.' :
        state === 'permission' ? 'Zezwól na powiadomienia Androida.' : '';
      if (button.textContent !== label) button.textContent = label;
      if (button.disabled !== (state === 'unavailable')) button.disabled = state === 'unavailable';
      if (status.textContent !== message) status.textContent = message;
      if (!button.dataset.nativePush) {
        button.dataset.nativePush = '1';
        button.addEventListener('click', event => {
          event.preventDefault(); event.stopImmediatePropagation();
          if (MesPush.state() === 'enabled') MesPush.disable(); else MesPush.enable();
          refresh();
        }, true);
      }
    }
    if (typeof window.mes2UnsubscribePush === 'function' && !window.mes2UnsubscribePush.nativeWrapped) {
      const original = window.mes2UnsubscribePush;
      const wrapped = async () => { MesPush.signOut(); return original(); };
      wrapped.nativeWrapped = true;
      window.mes2UnsubscribePush = wrapped;
    }
  }
  window.addEventListener('mes2-native-push-state', refresh);
  setInterval(refresh, 1500);
  refresh();
})();
