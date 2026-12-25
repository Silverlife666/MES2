const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const dateLabel = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('.') : d);
const number = (n, d = 1) =>
  Number(n).toLocaleString('pl-PL', { maximumFractionDigits: d, minimumFractionDigits: d });

export function shiftTable(rows, { employeeName, editable, canConfirm, counts }) {
  const body =
    rows
      .map((g, i) => {
        const status = g.flag
          ? 'Do sprawdzenia'
          : g.record?.confirmed
            ? 'Pełna (potwierdzona)'
            : g.defaultHours
              ? 'Pełna (domyślnie)'
              : 'Ustawiono ręcznie';
        const tone = g.flag
          ? 'warning'
          : g.record?.confirmed
            ? 'success'
            : g.defaultHours
              ? 'neutral'
              : 'info';
        return `<tr data-shift-row data-day="${esc(g.date)}"><td>${esc(dateLabel(g.date))}</td><td>${esc(g.shift)}</td><td>${esc(g.machine)}</td><td>${esc([...g.people].map((id) => employeeName(id)).join(', ') || '—')}</td><td class="shift-number">${number(g.produced, 0)}</td><td class="shift-number">${number(g.hours, Number.isInteger(g.hours) ? 0 : 2).replace(/,00$/, '')}</td><td class="shift-number">${number(g.down, 0)}</td><td class="shift-number">${g.effective ? number(g.rate) : '—'}</td><td class="shift-number">${g.ratio === null ? '—' : number(g.ratio * 100, 0) + '%'}</td><td><span class="shift-status shift-status--${tone}">${esc(status)}</span>${(counts.get(g.key) || 0) > 1 ? `<small> · ${counts.get(g.key)} zapisów czasu</small>` : ''}</td><td><div class="shift-actions">${editable(g) ? `<button type="button" class="shift-edit" data-edit-shift="${i}">Zmień</button>` : ''}${canConfirm && g.flag ? `<button type="button" class="shift-confirm" data-confirm-index="${i}">Potwierdź</button>` : ''}</div></td></tr>`;
      })
      .join('') || '<tr><td colspan="11">Brak wpisów produkcyjnych do zestawienia zmian.</td></tr>';
  return `<div class="shift-range"><label>Od<input type="date" data-shift-from></label><label>Do<input type="date" data-shift-to></label><button type="button" class="shift-clear" data-shift-clear>Wyczyść daty</button></div>
 <div class="table-wrap bobina-shifts-table"><table><thead><tr><th>Data</th><th>Zmiana</th><th>Maszyna</th><th>Pracownicy</th><th>Wykonano</th><th>Czas pracy [h]</th><th>Przestój [min]</th><th>szt./h</th><th>% normy</th><th>Status</th><th>Akcja</th></tr></thead><tbody>${body}</tbody></table></div>
 <p class="shift-empty" hidden>Brak zmian w wybranym okresie.</p>
 <dialog class="shift-dialog"><form><h3>Zmiana czasu pracy</h3><p data-shift-description></p><label>Czas pracy [h]<input name="hours" type="number" min="0.25" step="0.01" required></label><div class="shift-actions"><button type="button" class="shift-clear" data-shift-cancel>Anuluj</button><button class="shift-edit">Zapisz</button></div></form></dialog>`;
}
