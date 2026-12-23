import { sharedSession } from './shared-session.js?v=firmowe-20261223-12';

export function createPpwrStore(root,isCurrent){
 const client=sharedSession.client,canEdit=sharedSession.permissions.has('ppwr.document.edit');
 let version=null,baseline='',latest=null,ready=false,busy=false,pending=false,blocked=false,timer;
 const read=()=>client.request('rpc/mes2_ppwr_snapshot',{method:'POST',body:{}});
 const status=text=>{if(isCurrent()){const el=root.querySelector('#syncStatus');if(el)el.textContent=text}};
 const recovery=()=>{
  if(!isCurrent())return;
  let box=root.querySelector('#ppwr-cloud-recovery');
  if(!box){
   box=document.createElement('div');box.id='ppwr-cloud-recovery';box.className='panel';box.setAttribute('role','alert');
   box.innerHTML='<p>Zapis PPWR wstrzymany. Pobierz kopię zmian przed wczytaniem bazy.</p><button class="button" data-backup>Pobierz kopię</button> <button class="button" data-reload>Wczytaj bazę</button>';
   root.prepend(box);
   box.querySelector('[data-backup]').onclick=()=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({type:'ppwr-full',data:latest},null,2)],{type:'application/json'}));a.href=url;a.download='ppwr-kopia-zmian.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
   box.querySelector('[data-reload]').onclick=()=>{if(confirm('Odrzucić niezapisane zmiany i wczytać bazę?'))location.reload()};
  }
 };
 async function flush(){
  if(!ready||busy||blocked||!pending||!canEdit)return;
  pending=false;const json=JSON.stringify(latest);
  if(json===baseline){status('Dane zapisane w bazie testowej');return}
  busy=true;status('Zapisywanie w bazie…');
  try{const r=await client.request('rpc/mes2_ppwr_save',{method:'POST',body:{p_payload:JSON.parse(json),p_expected:version}});version=r.updated_at;baseline=json;status('Zapisano w bazie testowej')}
  catch(error){blocked=true;pending=true;status('Nie zapisano: '+error.message);recovery()}
  finally{busy=false;if(pending&&!blocked)queueMicrotask(flush)}
 }
 const beforeUnload=e=>{if(pending||busy||blocked){e.preventDefault();e.returnValue=''}};
 window.addEventListener('beforeunload',beforeUnload);
 const cleanup=setInterval(()=>{if(!isCurrent()&&!pending&&!busy&&!blocked){clearInterval(cleanup);window.removeEventListener('beforeunload',beforeUnload)}},5000);
 return {
  canEdit,
  async load(){const r=await read();version=r.updated_at;return r.payload},
  activate(state){latest=structuredClone(state);baseline=JSON.stringify(state);ready=true;status('Dane z bazy testowej')},
  queueSave(state){if(!ready||!canEdit)return;latest=structuredClone(state);pending=true;clearTimeout(timer);timer=setTimeout(flush,500);status(blocked?'Zapis wstrzymany':'Zapisywanie w bazie…')},
  async syncNow(){if(pending||busy||blocked)throw Error('Najpierw zakończ zapis lub pobierz kopię zmian.');const r=await read();return r.payload},
  imageSource:value=>value||'',uploadImage:async value=>value
 };
}
