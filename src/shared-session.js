import {createTestAuth} from './auth-test.js?v=production-shifts-18';
import {testProject} from './test-project.js';
const client=createTestAuth({...testProject,confirmedIsolated:true,storage:globalThis.sessionStorage});
let member=null,permissions=new Set(),initializing=null;
export const sharedSession={
 client,
 get member(){return member},
 get permissions(){return permissions},
 async verify(email){const m=await client.currentMember();if(!m){await client.signOut().catch(()=>{});throw new Error('Konto nie ma aktywnego dostępu.')}member={...m,email:email||m.email||''};permissions=new Set(await client.request('rpc/mes2_test_my_permissions',{method:'POST',body:{}}));return member},
 async initialize(){if(!initializing)initializing=(async()=>{if(await client.restore()){try{await this.verify()}catch{member=null;permissions=new Set();await client.signOut().catch(()=>{})}}return member})();return initializing},
 async signIn(email,password){const user=await client.signIn(email,password);try{return await this.verify(user.email)}catch(err){member=null;permissions=new Set();await client.signOut().catch(()=>{});throw err}},
 async signOut(){member=null;permissions=new Set();try{await client.signOut()}finally{window.dispatchEvent(new Event('mes2-session-ended'))}}
};
