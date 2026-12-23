import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductionAuth} from '../../src/auth-production.js';

const options={url:'https://hjadatjvyrjexgmicggi.supabase.co',publicKey:'sb_publishable_test',confirmedProduction:true};
const reply=(data,status=200)=>new Response(data===null?null:JSON.stringify(data),{status});

test('sesja przeżywa odświeżenie i odnawia token',async()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 let refreshes=0,logouts=0;
 const fetchImpl=async(url)=>{
  if(url.includes('grant_type=password'))return reply({access_token:'access',refresh_token:'refresh',expires_in:3600,user:{id:'test-id',email:'test@example.com'}});
  if(url.includes('grant_type=refresh_token')){refreshes++;return reply({access_token:'new',refresh_token:'rotated',expires_in:3600})}
  if(url.includes('/logout')){logouts++;return reply(null,204)}
  if(url.includes('mes2_members'))return reply([{user_id:'test-id',role:'owner',active:true}]);
  if(url.includes('my_permissions'))return reply(['module.bobina.access']);
  throw Error('Unexpected request');
 };
 const first=createProductionAuth({...options,storage,fetchImpl});await first.signIn('test@example.com','test-password');assert.equal((await first.currentMember()).role,'owner');
 const [key]=map.keys(),saved=JSON.parse(map.get(key));saved.expiresAt=0;map.set(key,JSON.stringify(saved));
 const second=createProductionAuth({...options,storage,fetchImpl});assert.equal(await second.restore(),true);assert.equal(refreshes,1);
 assert.equal((await second.currentMember()).email,'test@example.com');
 assert.deepEqual(await second.request('rpc/mes2_my_permissions',{method:'POST',body:{}}),['module.bobina.access']);
 await second.signOut();assert.equal(logouts,1);assert.equal(map.size,0);assert.equal(await createProductionAuth({...options,storage,fetchImpl}).restore(),false);
});

test('wspólna sesja przekazuje dozwolone operacje i blokuje nieznane',async()=>{
 const calls=[],client=createProductionAuth({...options,fetchImpl:async(url,request)=>{
  if(url.includes('grant_type=password'))return reply({access_token:'access',refresh_token:'refresh',expires_in:3600,user:{id:'test'}});
  calls.push({url,request});return url.endsWith('/rpc/mes2_hall_snapshot')?reply({orders:[]}):reply(null,204);
 }});
 await client.signIn('test@example.com','test-password');
 assert.deepEqual(await client.request('rpc/mes2_hall_snapshot',{method:'POST',body:{}}),{orders:[]});
 await client.request('rpc/mes2_hall_count',{method:'POST',body:{p_quantity:12}});
 assert.equal(calls[1].request.headers.Authorization,'Bearer access');
 assert.deepEqual(JSON.parse(calls[1].request.body),{p_quantity:12});
 await assert.rejects(client.request('rpc/not_allowed',{method:'POST'}),/Niedostępna/);
 assert.throws(()=>createProductionAuth({...options,url:'https://other.supabase.co'}));
});

test('administracja ponawia po odnowieniu sesji',async()=>{
 let refreshes=0,attempts=0;
 const client=createProductionAuth({...options,fetchImpl:async(url,request)=>{
  if(url.includes('grant_type=password'))return reply({access_token:'old',refresh_token:'refresh',expires_in:3600,user:{id:'test'}});
  if(url.includes('grant_type=refresh_token')){refreshes++;return reply({access_token:'new',refresh_token:'rotated',expires_in:3600})}
  if(url.includes('/functions/v1/mes2-admin-user')){attempts++;assert.equal(request.headers.Authorization,attempts===1?'Bearer old':'Bearer new');return attempts===1?reply({},401):reply({ok:true})}
  throw Error('Unexpected request');
 }});
 await client.signIn('test@example.com','test-password');assert.equal((await client.invokeAdminUser({action:'delete'})).ok,true);assert.equal(refreshes,1);assert.equal(attempts,2);
});