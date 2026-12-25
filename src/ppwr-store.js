import { sharedSession } from './shared-session.js?v=mes2-35';

export function createPpwrStore(root, isCurrent) {
  const client = sharedSession.client,
    canEdit = sharedSession.permissions.has('ppwr.document.edit');
  let version = null,
    baseline = '',
    latest = null,
    ready = false,
    busy = false,
    pending = false,
    blocked = false,
    timer;
  const images = new Map();
  const imagePath = (value) =>
    typeof value === 'string' && value.startsWith('storage://') ? value.slice(10) : null;
  const toDataUrl = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(Error('Nie udało się odczytać zdjęcia.'));
      reader.readAsDataURL(blob);
    });
  async function prepareImages(state) {
    const paths = new Set();
    function visit(value) {
      if (typeof value === 'string') {
        if (imagePath(value)) paths.add(value);
      } else if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object') Object.values(value).forEach(visit);
    }
    visit(state);
    const queue = [...paths].filter((uri) => !images.has(uri));
    let failed = 0;
    await Promise.all(
      Array.from({ length: Math.min(8, queue.length) }, async () => {
        while (queue.length && isCurrent()) {
          const uri = queue.shift();
          try {
            const blob = await client.ppwrStorage(imagePath(uri));
            if (!blob.type.startsWith('image/')) throw Error('Nieprawidłowy plik zdjęcia.');
            images.set(uri, await toDataUrl(blob));
          } catch {
            failed++;
          }
        }
      }),
    );
    return failed;
  }
  const read = () => client.request('rpc/mes2_ppwr_snapshot', { method: 'POST', body: {} });
  const status = (text) => {
    if (isCurrent()) {
      const el = root.querySelector('#syncStatus');
      if (el) el.textContent = text;
    }
  };
  const recovery = () => {
    if (!isCurrent()) return;
    let box = root.querySelector('#ppwr-cloud-recovery');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ppwr-cloud-recovery';
      box.className = 'panel';
      box.setAttribute('role', 'alert');
      box.innerHTML =
        '<p>Zapis PPWR wstrzymany. Pobierz kopię zmian przed wczytaniem bazy.</p><button class="button" data-backup>Pobierz kopię</button> <button class="button" data-reload>Wczytaj bazę</button>';
      root.prepend(box);
      box.querySelector('[data-backup]').onclick = () => {
        const a = document.createElement('a'),
          url = URL.createObjectURL(
            new Blob([JSON.stringify({ type: 'ppwr-full', data: latest }, null, 2)], {
              type: 'application/json',
            }),
          );
        a.href = url;
        a.download = 'ppwr-kopia-zmian.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      box.querySelector('[data-reload]').onclick = () => {
        if (confirm('Odrzucić niezapisane zmiany i wczytać bazę?')) location.reload();
      };
    }
  };
  async function flush() {
    if (!ready || busy || blocked || !pending || !canEdit) return;
    pending = false;
    const json = JSON.stringify(latest);
    if (json === baseline) {
      status('');
      return;
    }
    busy = true;
    status('Zapisywanie w bazie…');
    try {
      const r = await client.request('rpc/mes2_ppwr_save', {
        method: 'POST',
        body: { p_payload: JSON.parse(json), p_expected: version },
      });
      version = r.updated_at;
      baseline = json;
      status('');
    } catch (error) {
      blocked = true;
      pending = true;
      status('Nie zapisano: ' + error.message);
      recovery();
    } finally {
      busy = false;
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
    canEdit,
    async load() {
      const r = await read();
      version = r.updated_at;
      return r.payload;
    },
    activate(state) {
      latest = structuredClone(state);
      baseline = JSON.stringify(state);
      ready = true;
      status('');
    },
    queueSave(state) {
      if (!ready || !canEdit) return;
      latest = structuredClone(state);
      pending = true;
      clearTimeout(timer);
      timer = setTimeout(flush, 500);
      status(blocked ? 'Zapis wstrzymany' : 'Zapisywanie w bazie…');
    },
    async syncNow() {
      if (pending || busy || blocked)
        throw Error('Najpierw zakończ zapis lub pobierz kopię zmian.');
      const r = await read();
      return r.payload;
    },
    prepareImages,
    imageSource: (value) =>
      typeof value === 'string'
        ? imagePath(value)
          ? images.get(value) || ''
          : value.startsWith('data:image/')
            ? value
            : ''
        : '',
    async uploadImage(value) {
      if (typeof value !== 'string' || !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(value))
        throw Error('Nieobsługiwany format zdjęcia.');
      const blob = await (await fetch(value)).blob();
      if (blob.size > 1048576) throw Error('Zdjęcie przekracza 1 MB.');
      const ext = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/webp': 'webp',
        'image/gif': 'gif',
      }[blob.type];
      if (!ext || !sharedSession.member?.id)
        throw Error('Brak aktywnego konta lub nieobsługiwany format.');
      const path = sharedSession.member.id + '/' + crypto.randomUUID() + '.' + ext;
      await client.ppwrStorage(path, { blob });
      const uri = 'storage://' + path;
      images.set(uri, value);
      return uri;
    },
  };
}
