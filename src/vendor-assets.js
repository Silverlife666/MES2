const assets = {
  jspdf: {
    file: 'jspdf-3.0.3.min.js',
    ready: () => Boolean(globalThis.jspdf?.jsPDF),
    label: 'PDF',
  },
  xlsx: {
    file: 'xlsx-0.20.3.min.js',
    ready: () => Boolean(globalThis.XLSX),
    label: 'arkuszy',
  },
  pdfmake: {
    file: 'pdfmake-0.2.7.min.js',
    ready: () => Boolean(globalThis.pdfMake?.createPdf),
    label: 'TDS PDF',
  },
  'pdfmake-vfs': {
    file: 'pdfmake-vfs-0.2.7.js',
    ready: () => Boolean(globalThis.pdfMake?.vfs),
    label: 'czcionek PDF',
  },
};

const pending = new Map();

function loadAsset(name) {
  const asset = assets[name];
  if (!asset) return Promise.reject(new Error('Nieznana biblioteka: ' + name));
  if (asset.ready()) return Promise.resolve();
  if (pending.has(name)) return pending.get(name);

  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('../vendor/' + asset.file, import.meta.url).href;
    script.async = true;
    script.dataset.mesVendor = name;
    script.onload = () =>
      asset.ready()
        ? resolve()
        : reject(new Error('Biblioteka ' + asset.label + ' nie uruchomiła się poprawnie.'));
    script.onerror = () =>
      reject(new Error('Nie udało się załadować biblioteki ' + asset.label + '.'));
    document.head.append(script);
  }).finally(() => pending.delete(name));

  pending.set(name, promise);
  return promise;
}

export async function loadVendorAsset(name) {
  if (name === 'pdfmake') {
    await loadAsset('pdfmake');
    await loadAsset('pdfmake-vfs');
    return globalThis.pdfMake;
  }
  await loadAsset(name);
  return name === 'xlsx' ? globalThis.XLSX : globalThis.jspdf?.jsPDF;
}
