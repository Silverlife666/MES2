import { warnOptional } from './error-feedback.js?v=mes2-34';
const key = 'mes2-login-emails';
export function savedLoginAccounts() {
  try {
    const x = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(x) ? x.filter((v) => typeof v === 'string' && v.includes('@')) : [];
  } catch {
    return [];
  }
}
export async function refreshLoginAccounts(client, email) {
  let accounts = savedLoginAccounts();
  try {
    const result = await client.request('rpc/mes2_login_directory', { method: 'POST', body: {} });
    if (Array.isArray(result))
      accounts = result.filter((v) => typeof v === 'string' && v.includes('@'));
    else if (email) accounts.push(email);
  } catch {
    if (email) accounts.push(email);
  }
  accounts = [...new Set(accounts)].sort((a, b) => a.localeCompare(b, 'pl'));
  try {
    localStorage.setItem(key, JSON.stringify(accounts));
  } catch {
    warnOptional('login-accounts: opcjonalna operacja nie powiodła się.');
  }
  window.dispatchEvent(new Event('mes2-login-accounts-updated'));
}
export function bindLoginAccounts(form) {
  const select = form.querySelector('[data-login-accounts]'),
    email = form.elements.email;
  const fill = () => {
    const accounts = savedLoginAccounts();
    select.replaceChildren(
      new Option(accounts.length ? 'Wybierz zapisane konto' : 'Brak zapisanych kont', ''),
    );
    for (const address of accounts) select.add(new Option(address, address));
  };
  fill();
  select.addEventListener('change', () => {
    if (select.value) {
      email.value = select.value;
      form.elements.password.focus();
    }
  });
  window.addEventListener(
    'mes2-login-accounts-updated',
    () => {
      if (form.isConnected) fill();
    },
    { once: true },
  );
}
