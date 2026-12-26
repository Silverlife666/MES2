import { sharedSession } from './shared-session.js?v=mes2-43';

export async function openDocumentStore(module, root, isCurrent, getData, onReload) {
  const client = sharedSession.client;
  const read = () =>
    client.request('rpc/mes2_document_snapshot', { method: 'POST', body: { p_module: module } });
  const canonical = (x) =>
    JSON.stringify(x, (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, v[k]]),
          )
        : v,
    );
  const snapshot = await read();
  let dv = snapshot.draft_version,
    sv = snapshot.shared_version;
  let draftBase = canonical(snapshot.draft),
    sharedBase = canonical(snapshot.shared);
  let timer = null,
    busy = false,
    pending = false,
    blocked = false;
  const status = () => {
    if (!isCurrent()) return;
    const label = root.querySelector('[data-document-status]');
    if (label)
      label.textContent = blocked
        ? 'Zapis wstrzymany — pobierz kopię zmian.'
        : busy || pending
          ? 'Zapisywanie…'
          : '';
    const recovery = root.querySelector('[data-document-recovery]');
    if (recovery) recovery.hidden = !blocked;
  };
  async function flush() {
    if (busy || blocked || !pending) return;
    pending = false;
    const data = getData(),
      dj = canonical(data.draft),
      sj = canonical(data.shared);
    const draft = data.draft !== null && dj !== draftBase ? JSON.parse(dj) : null;
    const shared = sj !== sharedBase ? JSON.parse(sj) : null;
    if (!draft && !shared) {
      status();
      return;
    }
    busy = true;
    status();
    try {
      const r = await client.request('rpc/mes2_document_save', {
        method: 'POST',
        body: {
          p_module: module,
          p_draft: draft,
          p_shared: shared,
          p_draft_version: dv,
          p_shared_version: sv,
        },
      });
      if (draft) {
        dv = r.draft_version;
        draftBase = dj;
      }
      if (shared) {
        sv = r.shared_version;
        sharedBase = sj;
      }
    } catch (error) {
      blocked = true;
      pending = true;
      if (isCurrent()) {
        const e = root.querySelector('[data-document-error]');
        if (e) e.textContent = error.message;
      }
    } finally {
      busy = false;
      status();
      if (pending && !blocked) queueMicrotask(flush);
    }
  }
  const beforeUnload = (e) => {
    if (pending || busy || blocked) {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', beforeUnload);
  const cleanup = setInterval(() => {
    if (!isCurrent() && !pending && !busy && !blocked) {
      clearInterval(cleanup);
      window.removeEventListener('beforeunload', beforeUnload);
    }
  }, 5000);
  return {
    snapshot,
    save() {
      pending = true;
      clearTimeout(timer);
      timer = setTimeout(flush, 450);
      status();
    },
    async saveNow() {
      pending = true;
      clearTimeout(timer);
      while (busy) await new Promise((r) => setTimeout(r, 30));
      await flush();
      return !blocked;
    },
    bind() {
      root.querySelector('[data-document-backup]')?.addEventListener('click', () => {
        const a = document.createElement('a'),
          url = URL.createObjectURL(
            new Blob([JSON.stringify(getData(), null, 2)], { type: 'application/json' }),
          );
        a.href = url;
        a.download = module + '-kopia-zmian.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      root.querySelector('[data-document-reload]')?.addEventListener('click', () => {
        if (!confirm('Odrzucić niezapisane zmiany i wczytać bazę?')) return;
        if (busy) return;
        clearTimeout(timer);
        pending = false;
        blocked = false;
        clearInterval(cleanup);
        window.removeEventListener('beforeunload', beforeUnload);
        onReload();
      });
      status();
    },
  };
}
export const documentRecoveryMarkup = `<div data-document-recovery hidden><p data-document-error role="alert"></p><button class="button" data-document-backup>Pobierz kopię zmian</button> <button class="button" data-document-reload>Wczytaj bazę</button></div>`;
