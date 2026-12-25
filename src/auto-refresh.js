import { sharedSession } from './shared-session.js?v=mes2-42';

const active = new WeakMap();

// Odczytujemy dane dopiero po zmianie znacznika na serwerze.
export function installProductionRefresh(root, stage, refresh, isSaving = () => false) {
  active.get(root)?.();
  let stopped = false,
    busy = false,
    dirty = false,
    revision,
    lastRefresh = Date.now(),
    timer,
    observer;
  const heading = () =>
    root.querySelector('[data-production-module]')?.dataset.productionModule === stage;
  const safe = () =>
    !stopped &&
    root.isConnected &&
    heading() &&
    !document.hidden &&
    !dirty &&
    !isSaving() &&
    !document.querySelector('dialog[open], [role="dialog"], .modal-backdrop') &&
    !(
      root.contains(document.activeElement) &&
      document.activeElement?.matches('input,select,textarea,[contenteditable="true"]')
    );
  const mark = (e) => {
    if (e.target.matches('input,select,textarea,[contenteditable="true"]')) dirty = true;
  };
  observer = new MutationObserver((records) => {
    if (records.some((r) => r.target === root)) dirty = false;
  });
  observer.observe(root, { childList: true });
  async function check() {
    if (stopped || busy) return;
    if (!root.isConnected || !heading()) {
      stop();
      return;
    }
    if (!safe()) return;
    busy = true;
    try {
      const current = await sharedSession.client.request('rpc/mes2_production_revision', {
        method: 'POST',
        body: { p_stage: stage },
      });
      if (stopped) return;
      if (revision === undefined) {
        revision = null;
      }
      if ((current !== revision || Date.now() - lastRefresh >= 120000) && safe()) {
        const result = await refresh(safe);
        if (result !== false) {
          revision = current;
          lastRefresh = Date.now();
        }
      }
    } catch {
      /* Następna próba po odzyskaniu połączenia. */
    } finally {
      busy = false;
    }
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    observer.disconnect();
    root.removeEventListener('input', mark, true);
    root.removeEventListener('change', mark, true);
    window.removeEventListener('focus', check);
    document.removeEventListener('visibilitychange', check);
  }
  active.set(root, stop);
  root.addEventListener('input', mark, true);
  root.addEventListener('change', mark, true);
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', check);
  timer = setInterval(check, 30000);
  check();
  return stop;
}
