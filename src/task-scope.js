const normalize = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();
const choices = new Map();
const key = (member) => 'mes2-task-scope:' + normalize(member?.email);
export const canSeeAll = (member) =>
  ['admin', 'owner'].includes(member?.role) && !!normalize(member.email);
export function allTasks(member) {
  if (!canSeeAll(member)) return false;
  if (typeof window !== 'undefined' && typeof window.mesTaskAll === 'boolean')
    return window.mesTaskAll;
  try {
    return localStorage.getItem(key(member)) === 'all';
  } catch {
    return choices.get(key(member)) === 'all';
  }
}
export function scopedTasks(rows, member, alias) {
  if (allTasks(member)) return rows;
  const email = normalize(member?.email);
  if (!email) return [];
  const names = new Set([email]);
  if (normalize(alias)) names.add(normalize(alias));
  if (email === 'kasia@emburn.pl') {
    names.add('katarzyna');
    names.add('kasia');
  }
  if (email === 'info@emburn.pl') names.add('dariusz');
  return rows.filter((task) => names.has(normalize(task.employee)));
}
export function taskSwitch(container, member, refresh) {
  if (!canSeeAll(member)) return;
  const control = document.createElement('div');
  control.className = 'task-scope';
  control.setAttribute('role', 'group');
  control.setAttribute('aria-label', 'Zakres zadań');
  for (const [value, title] of [
    ['mine', 'Moje zadania'],
    ['all', 'Wszystkie zadania'],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.setAttribute('aria-pressed', String(allTasks(member) === (value === 'all')));
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      choices.set(key(member), value);
      try {
        localStorage.setItem(key(member), value);
      } catch {}
      if (typeof window.mesTaskAll === 'boolean') {
        window.mesTaskAll = value === 'all';
        window.chrome?.webview?.postMessage({ type: 'taskScope', all: window.mesTaskAll });
      }
      refresh();
      container.querySelector('.task-scope [aria-pressed=true]')?.focus({ preventScroll: true });
    };
    control.append(button);
  }
  container.prepend(control);
}
