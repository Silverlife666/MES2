import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers:{...cors,'Content-Type':'application/json'}});

Deno.serve(async request => {
  if(request.method==='OPTIONS')return new Response('ok',{headers:cors});
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  const url=Deno.env.get('SUPABASE_URL'), anon=Deno.env.get('SUPABASE_ANON_KEY'), service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!anon||!service||new URL(url).hostname!=='hjadatjvyrjexgmicggi.supabase.co'||Deno.env.get('MES2_EXPECTED_PROJECT_REF')!=='hjadatjvyrjexgmicggi')return json({error:'Brak konfiguracji funkcji serwerowej.'},500);
  const authorization=request.headers.get('Authorization');
  if(!authorization?.startsWith('Bearer '))return json({error:'Wymagane logowanie.'},401);
  try {
    const callerClient=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
    const token=authorization.slice('Bearer '.length).trim();
    if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return json({error:'Zaloguj się ponownie w panelu głównym.'},401);
    const {data:{user},error:userError}=await callerClient.auth.getUser(token);
    if(userError||!user)return json({error:'Sesja wygasła lub jest nieprawidłowa.'},401);
    const {data:permissions,error:permissionError}=await callerClient.rpc('mes2_my_permissions');
    if(permissionError||!Array.isArray(permissions)||!permissions.includes('system.permissions.manage'))return json({error:'Brak uprawnień administratora.'},403);
    const body=await request.json();
    if(body?.action==='confirm_email'){
      const {data:settings,error:lookupError}=await callerClient.rpc('mes2_admin_permissions');
      if(lookupError||!settings?.users?.some((member:{user_id:string})=>member.user_id===body.userId))return json({error:'Nie znaleziono konta MES.'},404);
      const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
      const {error}=await admin.auth.admin.updateUserById(body.userId,{email_confirm:true});
      if(error)return json({error:error.message},400);
      return json({ok:true});
    }
    if(body?.action==='set_password'){
      if(typeof body.userId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.userId)||typeof body.password!=='string'||body.password.length<12)return json({error:'Podaj poprawne konto i hasło o długości minimum 12 znaków.'},400);
      const {data:settings,error:lookupError}=await callerClient.rpc('mes2_admin_permissions');
      if(lookupError||!settings?.users?.some((member:{user_id:string})=>member.user_id===body.userId))return json({error:'Nie znaleziono konta MES.'},404);
      const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
      const {error}=await admin.auth.admin.updateUserById(body.userId,{password:body.password});
      if(error)return json({error:error.message},400);
      return json({ok:true});
    }
    if(body?.action==='delete'||body?.action==='delete_many'){
      const users=body.action==='delete'?[body.userId]:body.userIds;
      if(!Array.isArray(users)||users.length<1||users.length>50||users.some((id:unknown)=>typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))||new Set(users).size!==users.length)return json({error:'Wybierz od 1 do 50 różnych kont do usunięcia.'},400);
      const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
      let deleted=0;const skipped:string[]=[];
      for(const userId of users){
        // Check each account immediately before deletion. This lets a mixed
        // selection remove eligible accounts while retaining protected history.
        const {data:check,error:checkError}=await callerClient.rpc('mes2_admin_can_delete_member',{p_user:userId});
        if(checkError){console.error('delete preflight failed',userId,checkError);skipped.push(`${userId}: błąd sprawdzania: ${checkError.message}`);continue}
        if(!check?.allowed){skipped.push(`${userId}: ${check?.reason||'konto nie może zostać usunięte'}`);continue}
        const {error:deleteError}=await admin.auth.admin.deleteUser(userId);
        if(deleteError){console.error('auth.admin.deleteUser failed',userId,deleteError);skipped.push(`${userId}: błąd Supabase Auth: ${deleteError.message}`);continue}
        deleted++;
      }
      return json({ok:true,deleted,skipped});
    }
    if(!['invite','create'].includes(body?.action)||typeof body.email!=='string'||!/^\S+@\S+\.\S+$/.test(body.email.trim())||!['operator','owner','admin'].includes(body.role))return json({error:'Sprawdź adres e-mail i rolę.'},400);
    if(body.action==='create'&&(typeof body.password!=='string'||body.password.length<9))return json({error:'Hasło musi mieć co najmniej 9 znaków.'},400);
    const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:invited,error:inviteError}=body.action==='create'
      ? await admin.auth.admin.createUser({email:body.email.trim(),password:body.password,email_confirm:true})
      : await admin.auth.admin.inviteUserByEmail(body.email.trim(),{data:{mes2_invited_by:user.id}});
    if(inviteError||!invited.user)return json({error:inviteError?.message||'Nie udało się utworzyć zaproszenia.'},400);
    const {error:registerError}=await admin.rpc('mes2_admin_register_invited_member',{p_user:invited.user.id,p_role:body.role,p_actor:user.id});
    if(registerError){await admin.auth.admin.deleteUser(invited.user.id);return json({error:'Zaproszenie cofnięto, bo nie udało się przypisać konta w bazie testowej.'},500)}
    return json({ok:true,email:invited.user.email});
  } catch { return json({error:'Nie udało się wykonać operacji administracyjnej.'},500); }
});
