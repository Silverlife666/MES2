import { createProductionAuth } from './auth-production.js?v=firmowe-20261223-17';
const form=document.querySelector('#login'),status=document.querySelector('#status'),logout=document.querySelector('#logout');
let auth=null;
if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {form.hidden=true;status.textContent='Ekran testowy działa tylko na serwerze lokalnym.';}
form.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(form);status.textContent='Sprawdzanie konta testowego…';logout.hidden=true;auth=null;
  try {const client=createProductionAuth({url:String(f.get('url')),publicKey:String(f.get('key')).trim(),confirmedProduction:f.get('isolated')==='on'});const user=await client.signIn(String(f.get('email')),String(f.get('password')));form.elements.namedItem('password').value='';auth=client;logout.hidden=false;const member=await client.currentMember();status.textContent=member?`Konto ${user.email||user.id}; rola testowa: ${member.role}. Interfejs Bobiny nadal działa w trybie demonstracyjnym.`:'Konto zalogowane, ale nie ma aktywnego uprawnienia testowego.';}
  catch(error){form.elements.namedItem('password').value='';status.textContent=error.message||'Nie udało się wykonać testu.';}
});
logout.addEventListener('click',async()=>{if(!auth)return;try{await auth.signOut();status.textContent='Sesja testowa zakończona.';}catch{status.textContent='Lokalna sesja wyczyszczona; serwer nie potwierdził wylogowania.';}finally{auth=null;logout.hidden=true;}});
