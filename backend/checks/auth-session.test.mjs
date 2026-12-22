import test from 'node:test';
import assert from 'node:assert/strict';
import {createTestAuth} from '../../src/auth-test.js';

test('jedna sesja przeżywa odświeżenie i odnawia token',async()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 let refreshes=0,logouts=0;
 const reply=data=>new Response(JSON.stringify(data),{status:200});
 const fetchImpl=async(url,options)=>{
  if(url.includes('grant_type=password'))return reply({access_token:'access',refresh_token:'refresh',expires_in:3600,user:{id:'test-id',email:'test@example.com'}});
  if(url.includes('grant_type=refresh_token')){refreshes++;return reply({access_token:'new',refresh_token:'rotated',expires_in:3600})}
  if(url.includes('/logout')){logouts++;return new Response(null,{status:204})}
  if(url.includes('mes2_test_members'))return reply([{user_id:'test-id',role:'owner',active:true}]);
  if(url.includes('my_permissions'))return reply(['module.bobina.access']);
  throw Error('Unexpected request');
 };
 const options={url:'https://test-project.supabase.co',publicKey:'sb_publishable_test',confirmedIsolated:true,storage,fetchImpl};
 const first=createTestAuth(options);await first.signIn('test@example.com','test-password');assert.equal((await first.currentMember()).role,'owner');
 const [key]=map.keys(),saved=JSON.parse(map.get(key));saved.expiresAt=0;map.set(key,JSON.stringify(saved));
 const second=createTestAuth(options);assert.equal(await second.restore(),true);assert.equal(refreshes,1);
 assert.equal((await second.currentMember()).email,'test@example.com');
 assert.deepEqual(await second.request('rpc/mes2_test_my_permissions',{method:'POST',body:{}}),['module.bobina.access']);
 await second.signOut();assert.equal(logouts,1);assert.equal(map.size,0);assert.equal(await createTestAuth(options).restore(),false);
});

test('Pakowanie może odczytać stan i wysłać zapis przez wspólną sesję',async()=>{
 const calls=[],reply=data=>new Response(JSON.stringify(data),{status:200});
 const client=createTestAuth({url:'https://test-project.supabase.co',publicKey:'sb_publishable_test',confirmedIsolated:true,
  fetchImpl:async(url,options)=>{
   if(url.includes('grant_type=password'))return reply({access_token:'access',refresh_token:'refresh',expires_in:3600,user:{id:'test-id',email:'test@example.com'}});
   calls.push({url,options});
   if(url.endsWith('/rpc/mes2_test_packing_snapshot'))return reply({orders:[]});
   if(url.endsWith('/rpc/mes2_test_packing_apply'))return new Response(null,{status:204});
   throw Error('Unexpected request');
  }});
 await client.signIn('test@example.com','test-password');
 assert.deepEqual(await client.request('rpc/mes2_test_packing_snapshot',{method:'POST',body:{}}),{orders:[]});
 await client.request('rpc/mes2_test_packing_apply',{method:'POST',body:{p_changes:[]}});
 assert.equal(calls.length,2);
 assert.equal(calls[1].options.headers.Authorization,'Bearer access');
 assert.deepEqual(JSON.parse(calls[1].options.body),{p_changes:[]});
 await assert.rejects(client.request('rpc/not_allowed',{method:'POST'}),/Niedostępna/);
});

test('Administracja odnawia sesję po odpowiedzi 401 i ponawia raz',async()=>{
 let refreshes=0,attempts=0;
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status});
 const client=createTestAuth({url:'https://test-project.supabase.co',publicKey:'sb_publishable_test',confirmedIsolated:true,
  fetchImpl:async(url,options)=>{
   if(url.includes('grant_type=password'))return reply({access_token:'old',refresh_token:'refresh',expires_in:3600,user:{id:'test'}});
   if(url.includes('grant_type=refresh_token')){refreshes++;return reply({access_token:'new',refresh_token:'rotated',expires_in:3600})}
   if(url.includes('/functions/v1/mes2-test-admin-user')){
    attempts++;
    assert.equal(options.headers.Authorization,attempts===1?'Bearer old':'Bearer new');
    return attempts===1?reply({error:'expired'},401):reply({ok:true,deleted:1});
   }
   throw Error('Unexpected request');
  }});
 await client.signIn('test@example.com','test-password');
 assert.equal((await client.invokeAdminUser({action:'delete',userId:'test'})).deleted,1);
 assert.equal(refreshes,1);assert.equal(attempts,2);
});


test('Hala może odczytać dane i zapisać liczenie przez wspólną sesję',async()=>{
 const calls=[],reply=data=>new Response(JSON.stringify(data),{status:200});
 const client=createTestAuth({url:'https://test-project.supabase.co',publicKey:'sb_publishable_test',confirmedIsolated:true,
  fetchImpl:async(url,options)=>{
   if(url.includes('grant_type=password'))return reply({access_token:'access',refresh_token:'refresh',expires_in:3600,user:{id:'test'}});
   calls.push({url,options});
   if(url.endsWith('/rpc/mes2_test_hall_snapshot'))return reply({orders:[]});
   if(url.endsWith('/rpc/mes2_test_hall_count'))return new Response(null,{status:204});
   throw Error('Unexpected request');
  }});
 await client.signIn('test@example.com','test-password');
 assert.deepEqual(await client.request('rpc/mes2_test_hall_snapshot',{method:'POST',body:{}}),{orders:[]});
 await client.request('rpc/mes2_test_hall_count',{method:'POST',body:{p_order:'test',p_stage:'wip1',p_quantity:12}});
 assert.equal(calls[1].options.headers.Authorization,'Bearer access');
 assert.deepEqual(JSON.parse(calls[1].options.body),{p_order:'test',p_stage:'wip1',p_quantity:12});
 await assert.rejects(client.request('rpc/not_allowed',{method:'POST'}),/Niedostępna/);
});

test('Karta pracy korzysta ze wspólnej sesji do odczytu i zapisu',async()=>{
 const calls=[],reply=data=>new Response(JSON.stringify(data),{status:200});
 const client=createTestAuth({url:'https://test-project.supabase.co',publicKey:'sb_publishable_test',confirmedIsolated:true,
  fetchImpl:async(url,options)=>{
   if(url.includes('grant_type=password'))return reply({access_token:'access',refresh_token:'refresh',expires_in:3600,user:{id:'test'}});
   calls.push({url,options});
   if(url.endsWith('/rpc/mes2_test_card_snapshot'))return reply({entries:[]});
   if(url.endsWith('/rpc/mes2_test_card_apply'))return new Response(null,{status:204});
   throw Error('Unexpected request');
  }});
 await client.signIn('test@example.com','test-password');
 assert.deepEqual(await client.request('rpc/mes2_test_card_snapshot',{method:'POST',body:{}}),{entries:[]});
 await client.request('rpc/mes2_test_card_apply',{method:'POST',body:{p_changes:[{op:'delete',data:{id:'test'}}]}});
 assert.equal(calls[1].options.headers.Authorization,'Bearer access');
 assert.equal(JSON.parse(calls[1].options.body).p_changes[0].op,'delete');
});
