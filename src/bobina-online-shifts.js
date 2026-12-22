import {shiftGroups,shiftBounds} from './bobina-shifts.js?v=production-shifts-18';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const key=(d,s,m)=>JSON.stringify([d,String(s),m]);
const defaults=['06:00-14:00','14:00-22:00','22:00-06:00'];
export function mountOnlineShifts(root,{entries,shifts,config={},can,client,refresh}){
 const all=can('bobina.shift.read_all'),write=can('bobina.shift.add'),configure=can('bobina.config');
 const times=Array.isArray(config.shiftTimes)&&config.shiftTimes.length===3?config.shiftTimes:defaults;
 const norms=Array.isArray(config.shiftNorms)?config.shiftNorms:Object.entries(config.norms||{}).map(([machine,value])=>({machine,paper:'',value:Number(value)}));
 const records=[...shifts].sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))||String(a.id).localeCompare(String(b.id)));
 const unique=new Map(),counts=new Map();
 for(const s of records){const k=key(s.day,s.shift,s.machine);unique.set(k,{key:k,hours:Number(s.hours),confirmed:!!s.confirmed});counts.set(k,(counts.get(k)||0)+1)}
 const actual=entries.map(e=>({date:e.day,shift:String(e.shift),machine:e.machine,produced:Number(e.produced)||0,downMinutes:Number(e.downtime_minutes)||0,paper:e.paper,employee:e.employee_id}));
 const productionKeys=new Set(actual.map(e=>key(e.date,e.shift,e.machine)));
 // Zmiana w zestawieniu powstaje wyłącznie z wpisów produkcyjnych.
 // Zapisany czas jest przypisany do istniejącej grupy i pozostaje w bazie.
 const rows=shiftGroups({entries:actual,shifts:[...unique.values()],shiftTimes:times,shiftNorms:norms,shiftThreshold:config.suspPct??60});
 const accepted=rows.filter(g=>!g.flag&&productionKeys.has(g.key)),hours=accepted.reduce((n,g)=>n+g.effective,0),made=accepted.reduce((n,g)=>n+g.produced,0);
 root.innerHTML=`<section class="panel bobina-shifts-view"><h2>${all?'Czas pracy i normy zmian':'Moje zmiany'}</h2>
 <p class="panel-note">Zmiany oznaczone „do sprawdzenia” są pomijane przy wyliczaniu wydajności zbiorczej. Operatorzy nie mają dostępu do edycji historii.</p>
 ${all?`<p>Wydajność zbiorcza zaakceptowanych zmian: <strong>${hours?(made/hours).toFixed(1)+' szt./h':'—'}</strong> · Pominięto zmian do sprawdzenia: ${rows.filter(g=>g.flag).length}</p>`:''}
 <div class="table-wrap bobina-shifts-table"><table><thead><tr><th>Data</th><th>Zmiana</th><th>Maszyna</th><th>Wykonano</th><th>Godziny</th><th>Przestój [min]</th><th>szt./h</th><th>% odniesienia</th><th>Status</th><th>Akcja</th></tr></thead><tbody>
 ${rows.map(g=>`<tr><td>${esc(g.date)}</td><td>${esc(g.shift)}</td><td>${esc(g.machine)}</td><td>${productionKeys.has(g.key)?g.produced:'—'}</td><td>${g.hours}</td><td>${g.down}</td><td>${productionKeys.has(g.key)&&g.effective?g.rate.toFixed(1):'—'}</td><td>${productionKeys.has(g.key)&&g.ratio!==null?(g.ratio*100).toFixed(0)+'% ('+g.source+')':'—'}</td><td>${g.flag?'Do sprawdzenia':g.record?.confirmed?'Potwierdzona':g.defaultHours?'Domyślny czas':'Czas ustawiony'}${(counts.get(g.key)||0)>1?' · '+counts.get(g.key)+' zapisów czasu':''}</td><td>${write&&all&&g.flag?`<button type="button" data-confirm="${esc(g.key)}">Potwierdź pełną</button>`:''}</td></tr>`).join('')||'<tr><td colspan="10">Brak wpisów produkcyjnych do zestawienia zmian.</td></tr>'}</tbody></table></div>
 ${write?`<form id="shift-online-form" class="demo-form bobina-shift-form"><label>Data<input name="day" type="date" required></label><label>Zmiana<select name="shift"><option>1</option><option>2</option><option>3</option></select></label><label>Maszyna<input name="machine" required maxlength="100"></label><label>Czas pracy [h]<input name="hours" type="number" min="0.25" max="24" step="0.01" required></label><button class="button">Ustaw czas pracy</button></form>`:''}
 <p id="shift-online-status" role="status"></p></section>
 ${configure?`<section class="panel bobina-shifts-view"><h2>Konfiguracja norm i zmian</h2>
 <form id="shift-online-norm" class="demo-form bobina-shift-form"><label>Maszyna<input name="machine" required maxlength="100"></label><label>Papier (puste = wszystkie)<input name="paper" maxlength="100"></label><label>Norma [szt./h], 0 usuwa<input name="value" type="number" min="0" step="any" required></label><button class="button">Zapisz normę</button></form>
 <p>${norms.map(n=>esc(n.machine)+' / '+esc(n.paper||'wszystkie')+': '+esc(n.value)+' szt./h').join('<br>')||'Brak norm.'}</p>
 <form id="shift-online-config" class="demo-form bobina-shift-form">${times.map((t,i)=>`<label>Zmiana ${i+1}<input name="time${i}" value="${esc(t)}" required></label>`).join('')}
 <label>Próg [%], 0 wyłącza<input name="threshold" type="number" min="0" max="100" step="1" value="${esc(config.suspPct??60)}" required></label><button class="button">Zapisz ustawienia</button></form></section>`:''}`;
 const status=root.querySelector('#shift-online-status');
 const run=async (resource,body)=>{try{await client.request(resource,{method:'POST',body});await refresh('Zapisano ustawienia zmian.')}catch(e){status.textContent=e.message}};
 const save=(day,shift,machine,hours,confirmed=false)=>run('rpc/mes2_test_save_shift',{p_day:day,p_shift:Number(shift),p_machine:machine,p_hours:hours,p_confirmed:confirmed});
 root.querySelector('#shift-online-form')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),day=f.get('day'),shift=f.get('shift'),h=Number(f.get('hours')),bounds=shiftBounds(day,shift,times);if(!productionKeys.has(key(day,shift,String(f.get('machine')).trim()))){status.textContent='Brak wpisów produkcyjnych dla tej daty, zmiany i maszyny.';return}if(!bounds||h<.25||h>bounds.duration){status.textContent='Czas musi mieścić się w długości zmiany.';return}save(day,shift,String(f.get('machine')).trim(),h)});
 root.querySelectorAll('[data-confirm]').forEach(b=>b.onclick=()=>{const g=rows.find(x=>x.key===b.dataset.confirm);if(g)save(g.date,g.shift,g.machine,g.bounds.duration,true)});
 const saveConfig=c=>run('rpc/mes2_test_save_bobina_config',{p_config:c});
 root.querySelector('#shift-online-norm')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),machine=String(f.get('machine')).trim(),paper=String(f.get('paper')).trim(),value=Number(f.get('value')),updated=norms.filter(n=>n.machine!==machine||(n.paper||'')!==paper);if(value>0)updated.push({machine,paper,value});saveConfig({...config,shiftNorms:updated})});
 root.querySelector('#shift-online-config')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),shiftTimes=[0,1,2].map(i=>String(f.get('time'+i))),suspPct=Number(f.get('threshold'));if(!shiftTimes.every((t,i)=>shiftBounds('2026-01-01',i+1,shiftTimes))){status.textContent='Sprawdź godziny zmian.';return}saveConfig({...config,shiftTimes,suspPct})});
}
