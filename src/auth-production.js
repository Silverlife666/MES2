import { warnOptional } from './error-feedback.js?v=mes2-60';
// Adapter dla oddzielnego projektu testowego; używany tylko przez widok Bobiny — test online.
// Klucz publiczny publishable/anon nie jest poświadczeniem użytkownika.
export function createProductionAuth({
  url,
  publicKey,
  confirmedProduction,
  fetchImpl = fetch,
  storage = null,
}) {
  const parsed = new URL(url);
  if (
    confirmedProduction !== true ||
    parsed.protocol !== 'https:' ||
    !/^[a-z0-9-]+\.supabase\.co$/.test(parsed.hostname) ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash ||
    parsed.port ||
    parsed.username ||
    parsed.password ||
    parsed.hostname !== 'hjadatjvyrjexgmicggi.supabase.co'
  )
    throw new Error('Wymagany jest odrębny projekt testowy Supabase.');
  if (typeof publicKey !== 'string' || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publicKey))
    throw new Error('Wymagany jest klucz sb_publishable_ projektu testowego.');
  const base = parsed.origin;
  let accessToken = null,
    refreshToken = null,
    expiresAt = 0,
    refreshing = null,
    accountEmail = '';
  const storageKey = 'mes2-auth-' + parsed.hostname;
  const clear = () => {
    accessToken = null;
    refreshToken = null;
    expiresAt = 0;
    accountEmail = '';
    try {
      storage?.removeItem(storageKey);
    } catch {
      warnOptional('auth-production: opcjonalna operacja nie powiodła się.');
    }
  };
  const save = (data) => {
    if (!data.access_token || !data.refresh_token)
      throw new Error('Nieprawidłowa odpowiedź sesji.');
    accessToken = data.access_token;
    refreshToken = data.refresh_token;
    accountEmail = data.user?.email || accountEmail;
    expiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
    try {
      storage?.setItem(
        storageKey,
        JSON.stringify({ accessToken, refreshToken, expiresAt, accountEmail }),
      );
    } catch {
      warnOptional('auth-production: opcjonalna operacja nie powiodła się.');
    }
  };
  const ensure = async () => {
    if (accessToken && expiresAt > Date.now() + 60000) return;
    if (!refreshToken) throw new Error('Zaloguj się ponownie w panelu głównym.');
    if (!refreshing)
      refreshing = (async () => {
        const r = await fetchImpl(base + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          headers: { apikey: publicKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!r.ok) {
          clear();
          throw new Error('Sesja wygasła. Zaloguj się w panelu głównym.');
        }
        save(await r.json());
      })().finally(() => {
        refreshing = null;
      });
    await refreshing;
  };

  return {
    async restore() {
      try {
        const saved = JSON.parse(storage?.getItem(storageKey) || 'null');
        if (!saved) return false;
        accessToken = saved.accessToken;
        refreshToken = saved.refreshToken;
        expiresAt = saved.expiresAt || 0;
        accountEmail = saved.accountEmail || '';
        await ensure();
        return true;
      } catch {
        clear();
        return false;
      }
    },
    async signIn(email, password) {
      if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password)
        throw new Error('Uzupełnij dane logowania.');
      clear();
      const response = await fetchImpl(`${base}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: publicKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!response.ok) throw new Error('Nie udało się zalogować do bazy firmowej.');
      const data = await response.json();
      if (!data.access_token || !data.user?.id)
        throw new Error('Nieprawidłowa odpowiedź logowania.');
      save(data);
      return { id: data.user.id, email: data.user.email };
    },
    async currentMember() {
      await ensure();
      const response = await fetchImpl(`${base}/rest/v1/mes2_members?select=user_id,role,active`, {
        headers: { apikey: publicKey, Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) throw new Error('Nie udało się sprawdzić uprawnień.');
      const members = await response.json();
      return Array.isArray(members) && members.length === 1 && members[0].active
        ? { id: members[0].user_id, role: members[0].role, email: accountEmail }
        : null;
    },
    async request(resource, { method = 'GET', body, limit, offset } = {}) {
      await ensure();
      const allowed = new Set([
        'rpc/mes2_inbox',
        'rpc/mes2_inbox_action',
        'rpc/mes2_push_subscription',
        'rpc/mes2_backup_list',
        'rpc/mes2_backup_action',
        'rpc/mes2_order_report',
        'rpc/mes2_publish_card',
        'rpc/mes2_planned_cards',
        'rpc/mes2_bobina_next_index',
        'rpc/mes2_add_bobina_entry',
        'rpc/mes2_packing_plan',
        'rpc/mes2_production_revision',
        'mes2_orders',
        'mes2_entries',
        'mes2_shifts',
        'mes2_stock',
        'mes2_corrections',
        'mes2_schedule_state',
        'rpc/mes2_admin_members',
        'rpc/mes2_admin_audit_log',
        'rpc/mes2_admin_set_member',
        'rpc/mes2_admin_bulk_role',
        'rpc/mes2_admin_can_delete_member',
        'rpc/mes2_admin_permissions',
        'rpc/mes2_admin_set_permission',
        'rpc/mes2_admin_reset_permissions',
        'rpc/mes2_admin_set_role_permission',
        'rpc/mes2_my_permissions',
        'rpc/mes2_update_entry',
        'rpc/mes2_edit_bobina_entry',
        'rpc/mes2_save_stock',
        'rpc/mes2_save_shift',
        'rpc/mes2_delete_entry',
        'rpc/mes2_delete_entry_balanced',
        'rpc/mes2_correction_action',
        'rpc/mes2_update_order',
        'rpc/mes2_update_order_material',
        'rpc/mes2_delete_order',
        'rpc/mes2_create_order',
        'rpc/mes2_save_schedule',
        'rpc/mes2_schedule_snapshot',
        'rpc/mes2_ppwr_snapshot',
        'rpc/mes2_ppwr_save',
        'rpc/mes2_document_snapshot',
        'rpc/mes2_document_save',
        'rpc/mes2_packing_list_snapshot',
        'rpc/mes2_packing_list_save',
        'rpc/mes2_office_snapshot',
        'rpc/mes2_office_save',
        'rpc/mes2_save_schedule_checked',
        'rpc/mes2_bobina_settings',
        'rpc/mes2_save_bobina_config',
        'rpc/mes2_save_bobina_plan',
        'rpc/mes2_bobina_import_members',
        'rpc/mes2_import_bobina_archive',
        'rpc/mes2_atm_snapshot',
        'rpc/mes2_atm_apply',
        'rpc/mes2_card_snapshot',
        'rpc/mes2_card_apply',
        'rpc/mes2_hall_snapshot',
        'rpc/mes2_hall_count',
        'rpc/mes2_packing_snapshot',
        'rpc/mes2_packing_apply',
        'rpc/mes2_glue_upstream',
        'rpc/mes2_glue_snapshot',
        'rpc/mes2_glue_apply',
      ]);
      allowed.add('rpc/mes2_login_directory');
      allowed.add('rpc/mes2_tool_snapshot');
      allowed.add('rpc/mes2_tool_save');
      allowed.add('rpc/mes2_workspace_snapshot');
      allowed.add('rpc/mes2_workspace_save');
      allowed.add('rpc/mes2_client_portal_admin_snapshot');
      allowed.add('rpc/mes2_client_portal_register_client');
      allowed.add('rpc/mes2_client_portal_set_document');
      allowed.add('rpc/mes2_client_portal_add_document');
      allowed.add('rpc/mes2_client_portal_set_project_status');
      allowed.add('portal_documents');
      allowed.add('portal_projects');
      if (!allowed.has(resource) || !['GET', 'POST'].includes(method))
        throw new Error('Niedostępna operacja.');
      const params = new URLSearchParams();
      if (method === 'GET' && Number.isInteger(limit) && limit > 0 && limit <= 1000)
        params.set('limit', String(limit));
      if (method === 'GET' && Number.isInteger(offset) && offset >= 0)
        params.set('offset', String(offset));
      if (params.size) params.set('order', 'id.asc');
      const minimal =
        method === 'POST' &&
        ['mes2_entries', 'mes2_shifts', 'mes2_stock', 'mes2_corrections'].includes(resource);
      const response = await fetchImpl(
        `${base}/rest/v1/${resource}${params.size ? '?' + params : ''}`,
        {
          method,
          headers: {
            apikey: publicKey,
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            Prefer: minimal ? 'return=minimal' : 'return=representation',
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        },
      );
      if (!response.ok) {
        let detail = '';
        try {
          const error = await response.json();
          detail = error.message || error.error || '';
        } catch {
          warnOptional('auth-production: opcjonalna operacja nie powiodła się.');
        }
        throw new Error(
          response.status === 401
            ? 'Sesja wygasła lub jest nieprawidłowa.'
            : response.status === 403
              ? 'Brak uprawnień do tej operacji.'
              : detail || `Operacja nie powiodła się (${response.status}).`,
        );
      }
      if (response.status === 204) return null;
      const payload = await response.text();
      return payload.trim() ? JSON.parse(payload) : null;
    },
    async checkAndroidUpdate() {
      if (!globalThis.MesUpdates?.check) return;
      await ensure();
      globalThis.MesUpdates.check(accessToken, publicKey);
    },
    async ppwrStorage(path, { blob } = {}) {
      if (
        typeof path !== 'string' ||
        !/^([a-f0-9-]{36}\/){1,2}[a-zA-Z0-9_.-]+$/.test(path) ||
        path.includes('..')
      )
        throw new Error('Nieprawidłowa ścieżka zdjęcia.');
      await ensure();
      const encoded = path.split('/').map(encodeURIComponent).join('/');
      const url =
        base + '/storage/v1/object/' + (blob ? '' : 'authenticated/') + 'ppwr-images/' + encoded;
      let response;
      for (let attempt = 0; attempt < 2; attempt++) {
        const token = accessToken;
        response = await fetchImpl(url, {
          method: blob ? 'POST' : 'GET',
          headers: {
            apikey: publicKey,
            Authorization: 'Bearer ' + token,
            ...(blob ? { 'Content-Type': blob.type } : {}),
          },
          ...(blob ? { body: blob } : {}),
        });
        if (response.status !== 401 || attempt === 1) break;
        if (accessToken === token) expiresAt = 0;
        await ensure();
      }
      if (!response.ok)
        throw new Error(
          'Nie udało się ' +
            (blob ? 'zapisać' : 'pobrać') +
            ' zdjęcia PPWR (' +
            response.status +
            ').',
        );
      return blob ? null : response.blob();
    },
    async invokeAdminUser(body) {
      await ensure();
      let response;
      for (let attempt = 0; attempt < 2; attempt++) {
        const token = accessToken;
        response = await fetchImpl(`${base}/functions/v1/mes2-admin-user`, {
          method: 'POST',
          headers: {
            apikey: publicKey,
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        });
        if (response.status !== 401 || attempt === 1) break;
        if (accessToken === token) expiresAt = 0;
        await ensure();
      }
      if (!response.ok) {
        let detail = '';
        try {
          const failure = await response.json();
          detail = failure.error || failure.message || '';
        } catch {
          warnOptional('auth-production: opcjonalna operacja nie powiodła się.');
        }
        throw new Error(detail || `Operacja konta nie powiodła się (${response.status}).`);
      }
      return response.json();
    },
    async invokeClientPortalAdmin(body) {
      await ensure();
      const response = await fetchImpl(`${base}/functions/v1/mes2-client-portal-admin`, {
        method: 'POST',
        headers: {
          apikey: publicKey,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error || `Operacja portalu nie powiodła się (${response.status}).`);
      return result;
    },
    async portalStorage(path, { blob, signed = false } = {}) {
      await ensure();
      if (
        typeof path !== 'string' ||
        path.startsWith('/') ||
        path.split('/').some((part) => !part || part === '..')
      )
        throw new Error('Nieprawidłowa ścieżka pliku.');
      const encoded = path.split('/').map(encodeURIComponent).join('/');
      const endpoint = signed
        ? `${base}/storage/v1/object/sign/portal-private/${encoded}`
        : `${base}/storage/v1/object/portal-private/${encoded}`;
      const response = await fetchImpl(endpoint, {
        method: signed ? 'POST' : blob ? 'POST' : 'GET',
        headers: {
          apikey: publicKey,
          Authorization: `Bearer ${accessToken}`,
          ...(blob
            ? { 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'false' }
            : {}),
          ...(signed ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(signed ? { body: JSON.stringify({ expiresIn: 60 }) } : blob ? { body: blob } : {}),
      });
      if (!response.ok)
        throw new Error(
          signed
            ? 'Nie udało się przygotować bezpiecznego pobrania.'
            : `Nie udało się obsłużyć pliku (${response.status}).`,
        );
      if (signed) {
        const url = (await response.json()).signedURL;
        return url.startsWith('http') ? url : base + url;
      }
      return blob ? null : response.blob();
    },
    async sendPasswordReset(email) {
      await ensure();
      const response = await fetchImpl(`${base}/auth/v1/recover`, {
        method: 'POST',
        headers: { apikey: publicKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) throw new Error('Nie udało się wysłać wiadomości resetującej hasło.');
    },
    async signOut() {
      const token = accessToken;
      clear();
      if (!token) return;
      const response = await fetchImpl(`${base}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: publicKey, Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Nie udało się zakończyć sesji na serwerze.');
    },
  };
}
