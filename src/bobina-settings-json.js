const FORMAT = 'mes-bobina-settings';
export function parseBobinaSettings(text) {
  const data = JSON.parse(text);
  if (
    !data ||
    data.format !== FORMAT ||
    data.version !== 1 ||
    !data.config ||
    typeof data.config !== 'object' ||
    Array.isArray(data.config)
  )
    throw new Error('Wybierz plik ustawień Bobiny w formacie JSON.');
  const c = data.config;
  for (const key of [
    'machines',
    'employees',
    'papers',
    'reasons',
    'downReasons',
    'capacities',
    'lengths',
  ])
    if (
      key in c &&
      (!Array.isArray(c[key]) ||
        c[key].length > 1000 ||
        c[key].some((v) => typeof v !== 'string' && typeof v !== 'number'))
    )
      throw new Error('Nieprawidłowa lista: ' + key);
  if ('shift' in c && !['1', '2', '3'].includes(String(c.shift)))
    throw new Error('Nieprawidłowa zmiana.');
  if (
    'norms' in c &&
    (!c.norms ||
      typeof c.norms !== 'object' ||
      Array.isArray(c.norms) ||
      Object.values(c.norms).some((v) => !Number.isFinite(Number(v)) || Number(v) <= 0))
  )
    throw new Error('Nieprawidłowe normy.');
  if (
    data.shiftTimes != null &&
    (!Array.isArray(data.shiftTimes) ||
      data.shiftTimes.length !== 3 ||
      data.shiftTimes.some(
        (v) =>
          typeof v !== 'string' ||
          !/^([01]\d|2[0-3]):[0-5]\d\s*[-–]\s*([01]\d|2[0-3]):[0-5]\d$/.test(v),
      ))
  )
    throw new Error('Nieprawidłowe godziny zmian.');
  if (
    data.shiftThreshold != null &&
    (!Number.isFinite(Number(data.shiftThreshold)) ||
      Number(data.shiftThreshold) < 0 ||
      Number(data.shiftThreshold) > 100)
  )
    throw new Error('Nieprawidłowy próg zmian.');
  return data;
}
export function mountBobinaSettingsJson(container, { getSettings, applySettings, notify }) {
  const form =
    container.querySelector('#local-config') || container.querySelector('#online-config');
  if (!form) return;
  const box = document.createElement('section');
  box.className = 'panel';
  box.innerHTML =
    '<h3>Import / eksport ustawień JSON</h3><p>Plik zawiera konfigurację Bobiny, bez zleceń i wpisów produkcyjnych.</p><button type="button" class="button" data-export>Eksportuj ustawienia JSON</button><label>Importuj ustawienia JSON <input type="file" accept=".json,application/json" data-import></label>';
  form.after(box);
  box.querySelector('[data-export]').onclick = () => {
    const blob = new Blob(
        [JSON.stringify({ format: FORMAT, version: 1, ...getSettings() }, null, 2)],
        { type: 'application/json' },
      ),
      url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = 'bobina-ustawienia.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  box.querySelector('[data-import]').onchange = async (e) => {
    const input = e.currentTarget,
      file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 1000000) throw new Error('Plik ustawień jest zbyt duży.');
      const data = parseBobinaSettings(await file.text());
      await applySettings(data);
      notify('Zaimportowano ustawienia Bobiny.');
    } catch (err) {
      notify(err.message || 'Nie udało się wczytać ustawień.');
    } finally {
      input.value = '';
    }
  };
}
