import { sharedSession } from './shared-session.js?v=session-25';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const names={admin:'Administrator',owner:'Właściciel',operator:'Operator'};
export async function mountModulePermissions(root,moduleKey,moduleName){
 const api=sharedSession.client;
 if(!sharedSession.permissions.has('system.permissions.manage')&&sharedSession.member?.role!=='admin'){root.innerHTML='<p>Brak uprawnienia do zarządzania.</p>';return}
 async function render(message=''){
  root.innerHTML='<section class="panel">Wczytywanie uprawnień…</section>';
  let data;
  try{data=await api.request('rpc/mes2_test_admin_permissions',{method:'POST',body:{}})}catch(e){root.innerHTML='<section class="panel" role="alert">'+esc(e.message)+'</section>';return}
  const catalog=(data.catalog||[]).filter(p=>p.module===moduleKey),roles=Object.fromEntries((data.roles||[]).map(r=>[r.role,r.permissions||{}]));
  const roleRows=catalog.map(p=>`<div class="role-default-row"><span><strong>${esc(p.title)}</strong><small>${esc(p.description)}</small></span>${['operator','owner'].map(r=>`<label>${names[r]}<input type="checkbox" data-role="${r}" data-key="${esc(p.key)}" ${roles[r]?.[p.key]?'checked':''} ${p.key==='system.permissions.manage'?'disabled':''}></label>`).join('')}<span class="admin-default">Administrator · zawsze włączone</span></div>`).join('');
  const accounts=data.users||[];
  const accountList=accounts.map(u=>`<li><span><strong>${esc(u.email||'Konto bez e-maila')}</strong><small>${esc(names[u.role]||u.role)} · ${u.active?'aktywne':'zablokowane'}</small><details><summary>Identyfikator konta</summary><small>${esc(u.user_id)}</small></details></span></li>`).join('');
  const accountForm=accounts.length?`<form data-account-form class="demo-form">
   <label>Konto<select name="user" required>${accounts.map(u=>`<option value="${esc(u.user_id)}">${esc(u.email||u.user_id)} · ${esc(names[u.role]||u.role)}</option>`).join('')}</select></label>
   <label>Rola<select name="role">${['operator','owner','admin'].map(r=>`<option value="${r}">${names[r]}</option>`).join('')}</select></label>
   <label>Status<select name="active"><option value="true">Aktywne</option><option value="false">Zablokowane</option></select></label>
   <button class="button">Zapisz uprawnienia</button></form>`:'<p>Brak kont.</p>';
  const users=(data.users||[]).filter(u=>u.role!=='admin').map(u=>`<details class="permission-group"><summary>${esc(u.email||u.user_id)} · ${esc(names[u.role]||u.role)}</summary>${catalog.map(p=>{const overrides=u.overrides||{},checked=Object.hasOwn(overrides,p.key)?overrides[p.key]:Boolean(roles[u.role]?.[p.key]);return `<label class="permission-row"><span><strong>${esc(p.title)}</strong><small>${esc(p.description)} · ${Object.hasOwn(overrides,p.key)?'ustawienie użytkownika':'domyślne dla roli'}</small></span><input type="checkbox" data-user="${esc(u.user_id)}" data-key="${esc(p.key)}" ${checked?'checked':''}></label>`}).join('')}</details>`).join('');
  root.innerHTML=`<section class="panel online-panel"><div class="online-section-head"><div><span class="online-kicker">KONFIGURACJA</span><h2>Uprawnienia · ${esc(moduleName)}</h2></div><p>Wspólne ustawienia z Administracją.</p></div><p>Wybierz konto według adresu e-mail. Zmiany roli i statusu obowiązują w całym MES.</p><ul>${accountList||'<li>Brak kont.</li>'}</ul>${accountForm}<p class="panel-note">Zmiany obowiązują w całym MES. Indywidualne ustawienia konta mają pierwszeństwo przed domyślnymi prawami roli.</p><p data-permission-status role="status">${esc(message)}</p><h3>Domyślne uprawnienia ról</h3><div class="permission-modules"><details class="permission-group" open><summary>${esc(moduleName)}</summary>${roleRows||'<p>Brak praw w katalogu.</p>'}</details></div><h3>Uprawnienia użytkowników</h3><div class="permission-modules">${users||'<p>Brak kont do edycji.</p>'}</div><p><a href="#/administracja">Otwórz Administrację</a></p></section>`;
  const status=root.querySelector('[data-permission-status]');
  const save=async(name,body)=>{try{await api.request('rpc/'+name,{method:'POST',body});await sharedSession.verify(sharedSession.member?.email).catch(()=>{});await render('Zapisano uprawnienia we wspólnej Administracji.')}catch(e){status.textContent=e.message;status.setAttribute('role','alert');try{await render('Nie zapisano zmiany: '+e.message)}catch{}}};
  const accountFormElement=root.querySelector('[data-account-form]');
  if(accountFormElement){
   const sync=()=>{const u=accounts.find(a=>a.user_id===accountFormElement.elements.user.value);if(u){accountFormElement.elements.role.value=u.role;accountFormElement.elements.active.value=String(u.active)}};
   accountFormElement.elements.user.onchange=sync;sync();
   accountFormElement.onsubmit=async e=>{e.preventDefault();const f=new FormData(accountFormElement);await save('mes2_test_admin_set_member',{p_user:f.get('user'),p_role:f.get('role'),p_active:f.get('active')==='true'});};
  }
  root.querySelectorAll('[data-role][data-key]').forEach(i=>i.onchange=()=>save('mes2_test_admin_set_role_permission',{p_role:i.dataset.role,p_permission_key:i.dataset.key,p_allowed:i.checked}));
  root.querySelectorAll('[data-user][data-key]').forEach(i=>i.onchange=()=>save('mes2_test_admin_set_permission',{p_user:i.dataset.user,p_permission_key:i.dataset.key,p_allowed:i.checked}));
 }
 await render();
}
