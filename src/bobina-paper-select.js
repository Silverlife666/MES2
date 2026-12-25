const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export function paperSelect(papers, { value = '', all = false, required = false } = {}) {
  const list = [
    ...new Set((Array.isArray(papers) ? papers : []).map((x) => String(x).trim()).filter(Boolean)),
  ];
  if (value && !list.includes(String(value))) list.push(String(value));
  const selected = value || (!all ? list[0] : '') || '';
  return `<select name="paper" ${required ? 'required' : ''}>${all ? '<option value="">Wszystkie papiery</option>' : !list.length ? '<option value="">Brak typów w konfiguracji</option>' : ''}${list.map((p) => `<option value="${escape(p)}" ${p === selected ? 'selected' : ''}>${escape(p)}</option>`).join('')}</select>`;
}
export function setPaperValue(select, value) {
  if (!select) return;
  const text = String(value ?? '');
  if (text && ![...select.options].some((o) => o.value === text))
    select.add(new Option(text, text));
  select.value = text;
}
