import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req: Request) => {
  const token = Deno.env.get("MES2_PUSH_DISPATCH_TOKEN");
  if (req.method !== "POST" || !token || req.headers.get("authorization") !== "Bearer " + token)
    return new Response("Unauthorized", {status: 401});
  const publicKey = Deno.env.get("MES2_VAPID_PUBLIC");
  const privateKey = Deno.env.get("MES2_VAPID_PRIVATE");
  if (!publicKey || !privateKey) return new Response("Not configured", {status: 503});
  webpush.setVapidDetails("mailto:info@emburn.pl", publicKey, privateKey);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const {data: jobs, error} = await db.rpc("mes2_push_claim");
  if (error) return new Response("Claim failed", {status: 500});
  let sent = 0;
  for (const job of jobs || []) {
    try {
      await webpush.sendNotification(job.subscription, JSON.stringify({message: job.message, tag: job.inboxId || job.id}), {TTL: 600, urgency: "high"});
      await db.rpc("mes2_push_finish", {p_id: job.id, p_result: "sent"});
      sent++;
    } catch (e) {
      if ([404,410].includes((e as {statusCode?: number}).statusCode || 0))
        await db.rpc("mes2_push_finish", {p_id: job.id, p_result: "gone"});
    }
  }
  return Response.json({sent});
});
