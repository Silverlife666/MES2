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
