import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !service || new URL(url).hostname !== 'tjzbworbytwxmrkbhoee.supabase.co' || Deno.env.get('MES2_EXPECTED_PROJECT_REF') !== 'tjzbworbytwxmrkbhoee')
    return json({ error: 'Brak konfiguracji funkcji serwerowej.' }, 500);
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Wymagane logowanie.' }, 401);
  try {
    const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
    const token = authorization.slice('Bearer '.length).trim();
    const { data: { user }, error: userError } = await caller.auth.getUser(token);
    if (userError || !user) return json({ error: 'Sesja wygasła lub jest nieprawidłowa.' }, 401);
    const { data: perms, error: permsError } = await caller.rpc('mes2_test_my_permissions');
    if (permsError || !Array.isArray(perms) || !perms.includes('module.client-portal.access') || !perms.includes('client-portal.manage'))
      return json({ error: 'Brak uprawnień do zarządzania portalem.' }, 403);
    const body = await request.json();
    if (body?.action !== 'invite' || typeof body.email !== 'string' || !/^\S+@\S+\.\S+$/.test(body.email.trim()) || typeof body.company !== 'string' || body.company.trim().length < 2 || body.company.trim().length > 180 || typeof body.contact !== 'string' || body.contact.length > 180)
      return json({ error: 'Podaj poprawny e-mail, firmę i nazwę kontaktu.' }, 400);
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await admin.auth.admin.inviteUserByEmail(body.email.trim(), {
      data: { portal_invited_by: user.id },
      redirectTo: 'https://silverlife666.github.io/MES2/portal/',
    });
    if (error || !data.user) return json({ error: error?.message || 'Nie udało się wysłać zaproszenia.' }, 400);
    const { error: registrationError } = await admin.rpc('mes2_test_client_portal_register_client', {
      p_user: data.user.id, p_company: body.company.trim(), p_contact: body.contact,
    });
    if (registrationError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return json({ error: 'Zaproszenie cofnięto, bo nie udało się przypisać konta do firmy.' }, 500);
    }
    return json({ ok: true, email: data.user.email });
  } catch (error) {
    console.error('Client portal account operation failed', error);
    return json({ error: 'Nie udało się utworzyć konta portalu.' }, 500);
  }
});
