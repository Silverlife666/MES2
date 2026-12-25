export function downloadToolAnchor(anchor) {
  const native = globalThis.MesFiles;
  if (native?.saveFile && anchor.href.startsWith('blob:')) {
    const name = anchor.download || 'plik';
    void fetch(anchor.href)
      .then((r) => r.blob())
      .then((blob) => {
        const reader = new FileReader();
        reader.onload = () => native.saveFile(name, String(reader.result).split(',')[1]);
        reader.readAsDataURL(blob);
      })
      .catch(() => {});
    return;
  }
  globalThis.document.body.append(anchor);
  anchor.click();
  anchor.remove();
}
