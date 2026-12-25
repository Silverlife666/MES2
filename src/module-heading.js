import { sharedSession } from './shared-session.js?v=mes2-40';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export function moduleHeading(name, stage, description, kicker = null) {
  return `<section class="panel online-top production-heading" data-production-module="${esc(name.toLowerCase())}"><div><span class="online-kicker">${kicker ? esc(kicker) : stage == null ? 'MODUŁ EWIDENCJI' : `MODUŁ PRODUKCJI · ETAP ${esc(stage)}`}</span><h1>${esc(name)}</h1><p class="production-description">${esc(description)}</p></div><p id="online-status" role="status" aria-live="polite"></p></section>`;
}
export function bindModuleLogout(root) {
  const button = root.querySelector('[data-module-logout]');
  if (button)
    button.onclick = async () => {
      button.disabled = true;
      try {
        await sharedSession.signOut();
      } catch {
        button.disabled = false;
      }
    };
}
