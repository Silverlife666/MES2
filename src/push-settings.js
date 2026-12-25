import { sharedSession } from './shared-session.js?v=mes2-35';
export function installPushSettings() {
  const host = document.querySelector('#push-settings');
  if (!host) return;
  const button = host.querySelector('button'),
    status = host.querySelector('[role=status]');
  const supported = () =>
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let key = '',
    busy = false;
  const keyBytes = (s) =>
    Uint8Array.from(
      atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')),
      (c) => c.charCodeAt(0),
    );
  async function registration() {
    return navigator.serviceWorker.ready;
  }
  async function remove() {
    if (!supported()) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await sharedSession.client.request('rpc/mes2_push_subscription', {
      method: 'POST',
      body: { p_subscription: sub.toJSON(), p_remove: true },
    });
    await sub.unsubscribe();
  }
  window.mes2UnsubscribePush = remove;
  async function show() {
    host.hidden = !sharedSession.member;
    if (host.hidden) return;
    if (!supported()) {
      button.disabled = true;
      status.textContent = 'Powiadomienia push są niedostępne w tej przeglądarce.';
      return;
    }
    try {
      const response = await fetch(new URL('../release.json', import.meta.url), {
        cache: 'no-store',
      });
      key = (await response.json()).pushPublicKey || '';
      if (!key) {
        button.disabled = true;
        status.textContent = 'Powiadomienia push oczekują na konfigurację.';
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      button.textContent = sub ? 'Wyłącz powiadomienia push' : 'Włącz powiadomienia push';
      button.disabled = false;
      status.textContent = '';
    } catch {
      status.textContent = 'Nie można sprawdzić ustawień powiadomień.';
    }
  }
  button.onclick = async () => {
    if (busy || !key) return;
    busy = true;
    button.disabled = true;
    try {
      const reg = await registration(),
        existing = await reg.pushManager.getSubscription();
      if (existing) {
        await remove();
        status.textContent = 'Wyłączono powiadomienia.';
      } else {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted')
          throw Error('Zezwól na powiadomienia w ustawieniach urządzenia.');
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(key),
        });
        await sharedSession.client.request('rpc/mes2_push_subscription', {
          method: 'POST',
          body: { p_subscription: sub.toJSON(), p_remove: false },
        });
        status.textContent = 'Włączono powiadomienia.';
      }
    } catch (e) {
      status.textContent = e.message;
    } finally {
      busy = false;
      await show();
    }
  };
  sharedSession.initialize().then(show);
  addEventListener('mes2-session-started', show);
  addEventListener('mes2-session-ended', () => {
    host.hidden = true;
  });
}
