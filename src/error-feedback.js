// Informacje diagnostyczne nie zawierają danych konta ani treści dokumentów.
export function warnOptional(context) {
  console.warn('[MES] ' + context);
}

export function refreshFailed(root, section) {
  let notice = root.querySelector('[data-refresh-failed]');
  if (!notice) {
    notice = document.createElement('p');
    notice.dataset.refreshFailed = '';
    notice.className = 'panel-note';
    notice.setAttribute('role', 'status');
    root.prepend(notice);
  }
  notice.textContent =
    section +
    ': nie udało się odświeżyć danych. Sprawdź połączenie. Kolejna próba nastąpi automatycznie.';
}

export function refreshRecovered(root) {
  root.querySelector('[data-refresh-failed]')?.remove();
}
