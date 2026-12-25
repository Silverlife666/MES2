import { warnOptional } from './error-feedback.js';
import { sharedSession } from './shared-session.js?v=login-1';
import { createPpwrStore } from './ppwr-store.js?v=firmowe-20261223-18';
const scriptFiles = [
  '../vendor/ppwr/ppwr-legacy.js',
  '../vendor/ppwr/ppwr-storage-ui.js',
  '../vendor/ppwr/ppwr-templates.js',
  '../vendor/ppwr/ppwr-collapse.js',
  '../vendor/ppwr/ppwr-packinglist.js',
];

let scriptsReady;
function loadScript(path) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(path, import.meta.url).href + '?v=firmowe-20261223-18';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Nie udało się wczytać pliku modułu PPWR: ${path}`));
    document.head.append(script);
  });
}

async function prepareScripts() {
  if (!scriptsReady) {
    scriptsReady = (async () => {
      for (const file of scriptFiles) await loadScript(file);
    })();
  }
  return scriptsReady;
}

function showError(root, error) {
  const message = error instanceof Error ? error.message : String(error);
  root.innerHTML = `<section class="panel empty-panel" role="alert"><div class="eyebrow">BŁĄD MODUŁU</div><h1>Nie udało się otworzyć PPWR</h1><p>${message.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])}</p></section>`;
  console.error('PPWR module failed to mount:', error);
}

export async function mountPpwr(content) {
  content.style.maxWidth = 'none';
  content.style.width = '100%';
  content.style.margin = '0';
  content.style.padding = '20px 24px 48px';
  let style = document.querySelector('#ppwrStyles');
  if (!style) {
    style = document.createElement('link');
    style.id = 'ppwrStyles';
    style.rel = 'stylesheet';
    document.head.append(style);
  }
  style.href = `${new URL('../vendor/ppwr/ppwr.css', import.meta.url).href}?v=firmowe-20261223-18`;

  content.innerHTML =
    '<div class="ppwr-native"><div class="ppwr-loading panel">Wczytywanie dokumentacji PPWR…</div></div>';
  const root = content.querySelector('.ppwr-native');
  try {
    const response = await fetch(new URL('../vendor/ppwr/markup.html', import.meta.url));
    if (!response.ok)
      throw new Error(`Nie udało się wczytać formularza PPWR (${response.status}).`);
    if (!root.isConnected || location.hash !== '#/modul/ppwr') return;
    const markup = (await response.text())
      .replace('MODUŁ 10 · SUPABASE', 'DOKUMENTY · PPWR')
      .replace('Dokumentacja PPWR - Supabase', 'Dokumentacja PPWR');
    root.innerHTML = markup;
    const layout = document.createElement('style');
    layout.textContent = `
      #content:has(.ppwr-native){max-width:none!important;width:100%!important;margin:0!important;padding:20px 24px 48px!important}
      .ppwr-native{display:block!important;width:100%!important;max-width:none!important;min-width:0!important}
      .ppwr-native main.shell{display:block!important;width:100%!important;max-width:none!important;margin:0!important;padding:0 0 42px!important}
      .ppwr-native main.shell>header{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(540px,660px)!important;gap:34px!important;align-items:start!important;margin:0 0 22px!important}
      .ppwr-native main.shell>header h1{font-size:clamp(24px,2.1vw,30px)!important;line-height:1.16!important;white-space:nowrap!important}
      .ppwr-native main.shell>header .actions{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:10px!important;width:100%!important;max-width:none!important;margin:0!important;align-items:stretch!important}
      .ppwr-native main.shell>header .actions>button{min-width:0!important;min-height:40px!important;white-space:normal!important;padding:9px 10px!important;font-size:12px!important;line-height:1.25!important}
      .ppwr-native main.shell>header .actions #pdfLanguage{grid-column:span 2!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;min-width:0!important;padding:0 10px!important;font-size:12px!important}
      .ppwr-native main.shell>header .actions #pdfLanguage select{min-width:95px!important;max-width:130px!important;margin:0!important}
      .ppwr-native main.shell>header .actions #invoiceImport{grid-column:span 2!important}
      .ppwr-native main.shell>header .actions #syncNow,.ppwr-native main.shell>header .actions #file{display:none!important}
      .ppwr-native main.shell>section.card,.ppwr-native main.shell>details.calc-audit{display:block!important;align-items:initial!important;justify-content:initial!important;min-height:0!important;width:100%!important;max-width:none!important;margin:10px 0!important;padding:14px!important}
      .ppwr-native main.shell>section.card>.heading{display:flex!important;align-items:flex-start!important;justify-content:space-between!important}
      .ppwr-native main.shell>section.card>.grid,.ppwr-native main.shell>section.card>#details{display:grid!important}
      .ppwr-native main.shell>section.card>.table-wrap{display:block!important;width:calc(100% + 28px)!important}
      .ppwr-native main.shell>.stats{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important}
      .ppwr-native main.shell>#stats.stats{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;align-items:stretch!important;gap:14px!important;margin:12px 0!important}
      .ppwr-native main.shell>#stats.stats>.stat{display:block!important;min-width:0!important;width:auto!important;max-width:none!important;margin:0!important;padding:16px 18px!important;border-radius:10px!important;line-height:1.35!important}
      .ppwr-native main.shell>#stats.stats>.stat>b{display:block!important;margin:5px 0 2px!important;font-size:clamp(1.25rem,1.8vw,1.65rem)!important;line-height:1.2!important;overflow-wrap:anywhere!important}
      .ppwr-native main.shell>#stats.stats>.stat>small{display:block!important;margin-top:5px!important;line-height:1.35!important}
      .ppwr-native #details{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px 12px!important}
      .ppwr-native #details>label{display:block!important;min-width:0!important;margin:0!important;font-size:12px!important}
      .ppwr-native #details>label input{display:block!important;width:100%!important;height:35px!important;margin-top:4px!important;padding:6px 8px!important;font-size:12px!important}
      .ppwr-native #details>label:has(#perPalletInput){grid-column:auto!important}
      .ppwr-native .notice{margin:12px 0!important;padding:10px 14px!important}
      @media(max-width:1250px){#content:has(.ppwr-native){padding:18px!important}.ppwr-native main.shell>header{grid-template-columns:1fr!important;gap:18px!important}.ppwr-native main.shell>header h1{white-space:normal!important}.ppwr-native main.shell>header .actions{max-width:760px!important;justify-self:end!important}}
      @media(max-width:700px){#content:has(.ppwr-native){padding:14px!important}.ppwr-native main.shell>header .actions{grid-template-columns:repeat(2,minmax(0,1fr))!important;max-width:none!important}.ppwr-native main.shell>header .actions #invoiceImport,.ppwr-native main.shell>header .actions #pdfLanguage{grid-column:span 2!important}.ppwr-native #details{grid-template-columns:repeat(2,minmax(0,1fr))!important}.ppwr-native main.shell>#stats.stats{grid-template-columns:1fr!important;gap:9px!important}}
      @media(max-width:460px){.ppwr-native #details{grid-template-columns:1fr!important}}
    `;
    root.prepend(layout);
    const current = () => root.isConnected && location.hash === '#/modul/ppwr';
    const store = createPpwrStore(root, current);
    const payload = await store.load();
    const failedImages = await store.prepareImages(payload);
    if (failedImages && current()) {
      const warning = document.createElement('p');
      warning.className = 'panel';
      warning.setAttribute('role', 'alert');
      warning.textContent =
        'Nie udało się pobrać części zdjęć PPWR (' +
        failedImages +
        '). Odśwież stronę, aby spróbować ponownie.';
      root.prepend(warning);
    }
    if (!current()) return;
    window.PPWRCloud = {
      ...store,
      localOnly: false,
      currentUser: () => sharedSession.member,
      packingSnapshot: () =>
        sharedSession.client.request('rpc/mes2_packing_list_snapshot', {
          method: 'POST',
          body: {},
        }),
    };
    await prepareScripts();
    if (!current()) return;
    window.PPWRInitialize(payload || {});
    store.activate(window.PPWRGetState());
    window.PPWRRemountStorageControls?.();
    window.PPWRRemountPackingListButton?.();
    window.PPWREnsureCollapseBar?.();
    let legacy = null;
    try {
      legacy = JSON.parse(localStorage.getItem('module-10-ppwr-v2-local') || 'null');
    } catch {
      warnOptional('ppwr: opcjonalna operacja nie powiodła się.');
    }
    if (legacy && store.canEdit) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Przenieś dane lokalne PPWR';
      button.onclick = () => {
        if (
          !confirm(
            'Wczytać lokalny dokument i scalić archiwum z bazą? Bieżący dokument zostanie zastąpiony.',
          )
        )
          return;
        const existing = window.PPWRGetState();
        const archive = [...(existing.archive || [])];
        for (const entry of legacy.archive || [])
          if (!archive.some((x) => x.name === entry.name && x.at === entry.at)) archive.push(entry);
        window.PPWRInitialize({ ...legacy, archive });
        store.queueSave(window.PPWRGetState());
        button.remove();
      };
      root.querySelector('main.shell>header .actions')?.append(button);
    }
    if (!store.canEdit) {
      const lock = () =>
        root.querySelectorAll('input,select,textarea,button').forEach((el) => {
          if (
            el.matches('#massPdf,#docPdf,#export,#pdfLanguage,.collapse-bar button') ||
            el === logout
          )
            return;
          el.disabled = true;
        });
      lock();
      const observer = new MutationObserver(lock);
      observer.observe(root, { childList: true, subtree: true });
    }
  } catch (error) {
    if (root.isConnected) showError(root, error);
  }
}
