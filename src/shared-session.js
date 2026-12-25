import { warnOptional } from './error-feedback.js?v=mes2-41';
import { refreshLoginAccounts } from './login-accounts.js?v=mes2-41';
import { createProductionAuth } from './auth-production.js?v=mes2-41';
import { productionProject } from './production-project.js?v=mes2-41';
const client = createProductionAuth({
  ...productionProject,
  confirmedProduction: true,
  storage: globalThis.sessionStorage,
});
let member = null,
  permissions = new Set(),
  initializing = null;
export const sharedSession = {
  client,
  get member() {
    return member;
  },
  get permissions() {
    return permissions;
  },
  async verify(email) {
    const m = await client.currentMember();
    if (!m) {
      await client
        .signOut()
        .catch(() => warnOptional('Nie udało się zakończyć pomocniczej operacji.'));
      throw new Error('Konto nie ma aktywnego dostępu.');
    }
    member = { ...m, email: email || m.email || '' };
    permissions = new Set(
      await client.request('rpc/mes2_my_permissions', { method: 'POST', body: {} }),
    );
    void refreshLoginAccounts(client, member.email);
    return member;
  },
  async initialize() {
    if (!initializing)
      initializing = (async () => {
        if (await client.restore()) {
          try {
            await this.verify();
          } catch {
            member = null;
            permissions = new Set();
            await client
              .signOut()
              .catch(() => warnOptional('Nie udało się zakończyć pomocniczej operacji.'));
          }
        }
        return member;
      })();
    return initializing;
  },
  async signIn(email, password) {
    const user = await client.signIn(email, password);
    try {
      const verified = await this.verify(user.email);
      window.dispatchEvent(new Event('mes2-session-started'));
      return verified;
    } catch (err) {
      member = null;
      permissions = new Set();
      await client
        .signOut()
        .catch(() => warnOptional('Nie udało się zakończyć pomocniczej operacji.'));
      throw err;
    }
  },
  async signOut() {
    try {
      await window.mes2UnsubscribePush?.();
    } catch {
      warnOptional('shared-session: opcjonalna operacja nie powiodła się.');
    }
    member = null;
    permissions = new Set();
    try {
      await client.signOut();
    } finally {
      window.dispatchEvent(new Event('mes2-session-ended'));
    }
  },
};
