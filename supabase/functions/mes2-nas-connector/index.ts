// Serwerowa brama łącznika NAS. Łącznik zna tylko swój token urządzenia.
// Funkcja musi mieć wyłączone "Verify JWT" - uwierzytelnia token z nagłówka x-nas-token.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const BUCKET = 'portal-private';
const MAX_SIZE = 52428800;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const hex = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
// Klucze w Storage tylko ASCII; oryginalna nazwa zostaje w tytule dokumentu.
const safeName = (name: string) =>
  name.replace(/ł/g, 'l').replace(/Ł/g, 'L').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_').slice(-100) || 'plik';
const isUuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const isKey = (v: unknown) => typeof v === 'string' && v.length >= 1 && v.length <= 600 && !v.split('/').includes('..');
const isSize = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !service || new URL(url).hostname !== 'tjzbworbytwxmrkbhoee.supabase.co' || Deno.env.get('MES2_EXPECTED_PROJECT_REF') !== 'tjzbworbytwxmrkbhoee')
    return json({ error: 'Brak konfiguracji funkcji serwerowej.' }, 500);
  const token = request.headers.get('x-nas-token') ?? '';
  if (token.length < 32 || token.length > 200) return json({ error: 'Brak tokenu.' }, 401);
  try {
    const hash = await hex(token);
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const rpc = async (name: string, args: Record<string, unknown> = {}) => {
      const { data, error } = await admin.rpc(`mes2_test_nas_${name}`, { p_token_hash: hash, ...args });
      if (error) throw error;
      return data;
    };
    // Sprawdza token przed czymkolwiek innym i zwraca włączone firmy.
    const companies = await rpc('work');
    const body = await request.json().catch(() => null);
    const enabled = () => companies.find((c: any) => c.company_id === body.company_id && c.nas_to_client);

    if (body?.action === 'work') {
      for (const company of companies) {
        for (const project of company.projects) {
          const { data } = await admin.storage.from(BUCKET).createSignedUrl(project.storage_path, 900);
          project.download_url = data?.signedUrl ?? null;
        }
      }
      return json({ companies });
    }
    if (body?.action === 'report') {
      if (!isUuid(body.company_id) || !['to_nas', 'to_portal'].includes(body.direction) || !isKey(body.source_key) || !isSize(body.size ?? 0) || (body.project_id && !isUuid(body.project_id)))
        return json({ error: 'Nieprawidłowe dane.' }, 400);
      await rpc('report', {
        p_company: body.company_id, p_direction: body.direction, p_source_key: body.source_key,
        p_sha256: String(body.sha256 ?? ''), p_size: body.size ?? 0, p_status: body.status,
        p_error: String(body.error ?? ''), p_next_attempt: body.next_attempt_at ?? null, p_project: body.project_id ?? null,
      });
      return json({ ok: true });
    }
    if (body?.action === 'upload_url') {
      if (!isUuid(body.company_id) || !isKey(body.source_key)) return json({ error: 'Nieprawidłowe dane.' }, 400);
      if (!enabled()) return json({ error: 'Ten kierunek synchronizacji jest wyłączony.' }, 403);
      const path = `documents/nas/${body.company_id}/${crypto.randomUUID()}-${safeName(body.source_key.split('/').pop())}`;
      const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) throw error;
      return json({ storage_path: path, upload_url: data.signedUrl });
    }
    if (body?.action === 'register') {
      const prefix = `documents/nas/${body.company_id}/`;
      if (!isUuid(body.company_id) || !isKey(body.source_key) || !isSize(body.size) || body.size > MAX_SIZE || typeof body.storage_path !== 'string' || !body.storage_path.startsWith(prefix))
        return json({ error: 'Nieprawidłowe dane.' }, 400);
      if (!enabled()) return json({ error: 'Ten kierunek synchronizacji jest wyłączony.' }, 403);
      const name = body.storage_path.slice(prefix.length);
      const { data: list, error } = await admin.storage.from(BUCKET).list(prefix.slice(0, -1), { search: name });
      if (error) throw error;
      const object = list?.find((o: any) => o.name === name);
      if (!object || object.metadata?.size !== body.size) return json({ error: 'Plik w portalu jest niepełny lub go nie ma.' }, 409);
      const id = await rpc('register_document', {
        p_company: body.company_id, p_source_key: body.source_key, p_sha256: String(body.sha256 ?? ''),
        p_size: body.size, p_title: body.source_key.split('/').pop(), p_storage_path: body.storage_path,
      });
      return json({ document_id: id });
    }
    return json({ error: 'Nieznana operacja.' }, 400);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    console.error('NAS connector operation failed', code, (error as Error)?.message);
    if (code === '42501') return json({ error: 'Brak dostępu.' }, 403);
    return json({ error: 'Operacja nie powiodła się.' }, 500);
  }
});
