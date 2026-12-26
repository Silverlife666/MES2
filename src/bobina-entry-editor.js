const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export function mountBobinaEntryEditor(
  root,
  { entries, orders, employeeNames, config, client, refresh, canSetStatus = false },
) {
  const panel = root.querySelector('#bobina-entry-editor');
  if (!panel) return;
  const list = (values, current) =>
    [...new Set([...values, current].filter(Boolean))]
      .map((v) => `<option value="${esc(v)}" ${v === current ? 'selected' : ''}>${esc(v)}</option>`)
      .join('');
  const reasons = (values, current) =>
    `<option value="">— brak —</option>${list(values || [], current)}`;
  function open(id) {
    const row = entries.find((e) => e.id === id);
    if (!row) return;
    const order = orders.find((o) => o.id === row.order_id),
      parts = String(row.bobbin || '').split('|'),
      index = parts.length === 4 ? parts[3] : row.bobbin;
    const people = new Map(employeeNames);
    if (!people.has(row.employee_id)) people.set(row.employee_id, 'Pracownik bieżącego wpisu');
    const related = entries.filter(
      (e) => e.order_id === row.order_id && e.bobbin === row.bobbin,
    ).length;
    const otherProduced = entries
      .filter((e) => e.id !== row.id && e.order_id === row.order_id && e.bobbin === row.bobbin)
      .reduce((sum, e) => sum + Number(e.produced || 0), 0);
    panel.innerHTML = `<h3>Edycja wpisu produkcyjnego</h3><form id="bobina-edit-entry-form"><div class="bobina-full-edit-grid">
   <label>Data<input name="day" type="date" value="${esc(row.day)}" required></label>
   <label>Zlecenie<input value="${esc(order?.name || 'Zlecenie archiwalne')}" readonly></label>
   <label>Numer bobiny<input value="${esc(index)}" readonly></label>
   <label>Typ papieru<select name="paper">${list(config.papers || [], row.paper)}</select></label>
   <label>Pracownik<select name="employee_id" required>${[...people].map(([id, name]) => `<option value="${esc(id)}" ${id === row.employee_id ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>
   <label>Maszyna<select name="machine" required>${list(config.machines || [], row.machine)}</select></label>
   <label>Zmiana<select name="shift">${[1, 2, 3].map((n) => `<option ${Number(row.shift) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
   <label>Pojemność bobiny [m]<input name="capacity" type="number" min="0.01" step="any" value="${esc(row.capacity)}" required></label>
   <label>Długość rolki [m]<input name="length" type="number" min="0.01" step="any" value="${esc(row.roll_length)}" required></label>
   <label>Wykonano [szt.]<input name="produced" type="number" min="0" step="1" value="${esc(row.produced)}" required></label>
   <label>Szacowane [szt.]<input name="estimated" readonly></label>
   <label>Odpad [szt.]<input name="waste" type="number" min="0" step="1" value="${esc(row.waste || 0)}" required></label>
   <label>Przyczyna odpadu<select name="waste_reason">${reasons(config.reasons, row.waste_reason)}</select></label>
   <label>Przestój [min]<input name="downtime_minutes" type="number" min="0" max="1440" step="1" value="${esc(row.downtime_minutes || 0)}" required></label>
   <label>Przyczyna przestoju<select name="down_reason">${reasons(config.downReasons, row.down_reason)}</select></label>
   <label>Bobina zakończona?<select name="done"><option value="false" ${!row.done ? 'selected' : ''}>NIE</option><option value="true" ${row.done ? 'selected' : ''}>TAK</option></select></label>
   ${canSetStatus ? `<label class="bobina-edit-wide">Status wpisu<select name="record_status"><option value="production" ${!row.record_status || row.record_status === 'production' ? 'selected' : ''}>Zwykły wpis · status z historii bobiny</option><option value="inventory" ${row.record_status === 'inventory' ? 'selected' : ''}>Inwentaryzacja</option><option value="order_remnant" ${row.record_status === 'order_remnant' ? 'selected' : ''}>Resztka po zamknięciu zlecenia</option></select></label><p class="panel-note bobina-edit-wide">Inwentaryzacja i resztka pozwalają zamknąć zlecenie bez oznaczania bobiny jako zakończonej. Inwentaryzacja służy korekcie stanu, a resztka oznacza pozostały materiał.</p>` : ''}
   <label>Reszta bobiny [m]<input name="remaining" readonly></label>
   <label class="bobina-edit-wide">Uwagi<textarea name="notes" maxlength="1000">${esc(row.notes)}</textarea></label>
   <label class="bobina-edit-wide">Powód korekty<input name="reason" maxlength="500" required></label>
  </div>
  ${related > 1 ? '<p class="panel-note">Bobina ma kilka wpisów. Datę, maszynę i materiał można zmienić tylko przy pojedynczym wpisie.</p>' : ''}
  <p class="panel-note">Dla niezakończonej bobiny odpad jest zerowy, a reszta zostaje do wznowienia.</p>
  <div class="bobina-edit-buttons"><button class="button" type="submit">Zapisz zmiany</button><button type="button" data-cancel-entry>Anuluj</button></div><p role="status" data-edit-status></p></form>`;
    panel.hidden = false;
    const form = panel.querySelector('form'),
      status = panel.querySelector('[data-edit-status]'),
      field = (n) => form.elements.namedItem(n);
    const recalc = () => {
      const cap = Number(field('capacity').value),
        len = Number(field('length').value);
      field('estimated').value = len > 0 ? Math.floor(cap / len) : 0;
      field('remaining').value =
        field('done').value === 'true'
          ? 0
          : len > 0
            ? Math.max(0, Math.floor(cap / len) - otherProduced - Number(field('produced').value)) *
              len
            : 0;
      field('waste').readOnly = field('done').value !== 'true';
    };
    form.addEventListener('input', recalc);
    form.addEventListener('change', recalc);
    if (canSetStatus && field('record_status')) {
      const recordedProduced = String(row.produced ?? '');
      field('produced').addEventListener('change', () => {
        if (
          String(field('produced').value) !== recordedProduced &&
          field('record_status').value === 'production'
        ) {
          field('record_status').value = 'inventory';
        }
      });
    }
    recalc();
    form.querySelector('[data-cancel-entry]').onclick = () => {
      panel.hidden = true;
      panel.innerHTML = '';
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form)),
        reason = String(data.reason || '').trim();
      delete data.reason;
      delete data.estimated;
      delete data.remaining;
      data.done = data.done === 'true';
      if (!canSetStatus) delete data.record_status;
      if (!data.done) data.waste = 0;
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      try {
        await client.request('rpc/mes2_edit_bobina_entry', {
          method: 'POST',
          body: { p_id: row.id, p_data: data, p_reason: reason },
        });
        await refresh('Zapisano zmiany wpisu i audyt.');
      } catch (err) {
        status.textContent = err.message;
        submit.disabled = false;
      }
    };
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    field('day').focus({ preventScroll: true });
  }
  root
    .querySelectorAll('[data-edit-entry]')
    .forEach((b) => b.addEventListener('click', () => open(b.dataset.editEntry)));
}
