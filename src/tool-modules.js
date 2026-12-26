import { downloadToolAnchor } from './tool-views/download.js?v=mes2-43';
import { sharedSession } from './shared-session.js?v=mes2-43';
const names = { 'e-order': 'E-Order', 'box-paleta': 'Box Paleta' };
const stores = new Map();
globalThis.mesToolSend = (payload) => {
  if (!sharedSession.permissions.has('module.packing-list.access')) {
    alert('Brak dostępu do Packing List.');
    return;
  }
  if (!sharedSession.permissions.has('packinglist.document.edit')) {
    alert('Brak prawa edycji Packing List.');
    return;
  }
  sessionStorage.setItem('mes2-packing-handoff', JSON.stringify(payload));
  location.hash = '#/modul/packing-list';
};
function createStore(module, snapshot) {
  const api = sharedSession.client;
  let value = snapshot.data ?? null,
    version = snapshot.version,
    pending = false,
    busy = false,
    blocked = false,
    timer = null,
    listener = null;
  const notify = (message) => listener?.(message, blocked);
  const editable = () => sharedSession.permissions.has(module + '.edit');
  async function flush() {
    if (busy || blocked || !pending) return;
    pending = false;
    busy = true;
    const data = value;
    notify('Zapisywanie…');
    try {
      const r = await api.request('rpc/mes2_tool_save', {
        method: 'POST',
        body: { p_module: module, p_data: data, p_version: version },
      });
      version = r.version;
      notify('Zapisano w bazie MES.');
    } catch (e) {
      blocked = true;
      pending = true;
      notify('Nie zapisano. ' + e.message);
    } finally {
      busy = false;
      if (pending && !blocked) queueMicrotask(flush);
    }
  }
  function change(next) {
    if (blocked) throw Error('Zapis wstrzymany. Pobierz kopię i wczytaj bazę.');
    if (!editable()) throw Error('Brak prawa edycji.');
    value = next;
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(flush, 450);
    notify('Oczekiwanie na zapis…');
  }
  const storage = {
    getItem() {
      return value === null ? null : JSON.stringify(value);
    },
    setItem(key, raw) {
      change(JSON.parse(raw));
    },
    removeItem() {
      change(null);
    },
  };
  const before = (e) => {
    if (pending || busy || blocked) {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', before);
  return {
    storage,
    attach(fn) {
      listener = fn;
      notify(blocked ? 'Zapis wstrzymany.' : pending || busy ? 'Zapisywanie…' : 'Dane firmowe');
    },
    detach() {
      listener = null;
      clearTimeout(timer);
      void flush();
    },
    backup() {
      return JSON.stringify(value, null, 2);
    },
    async reload() {
      if (busy) return false;
      clearTimeout(timer);
      const r = await api.request('rpc/mes2_tool_snapshot', {
        method: 'POST',
        body: { p_module: module },
      });
      value = r.data ?? null;
      version = r.version;
      pending = false;
      blocked = false;
      notify('Wczytano bazę.');
      return true;
    },
    get dirty() {
      return pending || busy || blocked;
    },
    get blocked() {
      return blocked;
    },
  };
}
export async function mountTool(module, root) {
  const token = crypto.randomUUID();
  root.dataset.toolMount = token;
  const current = () =>
    root.isConnected && root.dataset.toolMount === token && location.hash === '#/modul/' + module;
  root.innerHTML = '<section class="panel">Pobieranie danych z bazy…</section>';
  try {
    const storeKey = sharedSession.member?.id + ':' + module;
    let store = stores.get(storeKey);
    if (!store || !store.dirty) {
      const snapshot = await sharedSession.client.request('rpc/mes2_tool_snapshot', {
        method: 'POST',
        body: { p_module: module },
      });
      if (!current()) return;
      store = createStore(module, snapshot);
      stores.set(storeKey, store);
    }
    if (!current()) return;
    root.innerHTML =
      '<section class="panel"><div class="online-section-head"><div><span class="online-kicker">NARZĘDZIA</span><h1>' +
      names[module] +
      '</h1></div></div><p data-tool-status role="status"></p><div class="workspace-tabs"><button class="button" data-tool-backup>Pobierz kopię JSON</button><button class="button" data-tool-reload>Wczytaj bazę</button></div><div data-tool-view></div></section>';
    const host = root.querySelector('[data-tool-view]'),
      shadow = host.attachShadow({ mode: 'open' }),
      status = root.querySelector('[data-tool-status]');
    const view =
      module === 'e-order'
        ? await import('./tool-views/e-order.js?v=mes2-43')
        : await import('./tool-views/box-paleta.js?v=mes2-43');
    if (!current()) return;
    const render = () => view.mountView(shadow, store.storage, globalThis.mesToolSend, render);
    render();
    store.attach((msg, blocked) => {
      if (current()) {
        status.textContent = msg;
        status.setAttribute('role', blocked ? 'alert' : 'status');
      }
    });
    root.querySelector('[data-tool-backup]').onclick = () => {
      const url = URL.createObjectURL(new Blob([store.backup()], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = module + '-dane.json';
      downloadToolAnchor(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    root.querySelector('[data-tool-reload]').onclick = async () => {
      if (store.dirty && !confirm('Odrzucić niezapisane zmiany? Pobierz wcześniej kopię.')) return;
      try {
        if (await store.reload()) render();
      } catch (e) {
        status.textContent = e.message;
      }
    };
    if (!sharedSession.permissions.has(module + '.edit')) {
      host.inert = true;
      status.textContent = 'Podgląd · brak prawa edycji';
    }
    const cleanup = setInterval(() => {
      if (!current()) {
        clearInterval(cleanup);
        store.detach();
      }
    }, 500);
  } catch (e) {
    if (current()) {
      root.innerHTML = '<section class="panel" role="alert"></section>';
      root.firstElementChild.textContent = 'Nie udało się otworzyć modułu: ' + e.message;
    }
  }
}
