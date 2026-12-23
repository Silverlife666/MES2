const b64url = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, b => String.fromCharCode(b)).join("")).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const encode = (s: string) => b64url(new TextEncoder().encode(s));

async function googleToken(account: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const head = encode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = encode(JSON.stringify({ iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = account.private_key.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claims));
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: head + "." + claims + "." + b64url(new Uint8Array(sig)) })
  });
  if (!response.ok) throw Error("Google authentication failed");
  return (await response.json()).access_token as string;
}

Deno.serve(async req => {
  const dispatch = Deno.env.get("MES2_PUSH_DISPATCH_TOKEN");
  if (req.method !== "POST" || !dispatch || req.headers.get("authorization") !== "Bearer " + dispatch)
    return new Response("Unauthorized", { status: 401 });
  const raw = Deno.env.get("MES2_FCM_SERVICE_ACCOUNT");
  if (!raw) return new Response("Not configured", { status: 503 });
  try {
    const account = JSON.parse(raw);
    if (account.project_id !== "emburn-mes") throw Error("Unexpected Firebase project");
    const access = await googleToken(account);
    const { createClient } = await import("npm:@supabase/supabase-js@2");
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: jobs, error } = await db.rpc("mes2_android_push_claim");
    if (error) throw Error("Claim failed");
    let sent = 0, gone = 0, failed = 0;
    for (const job of jobs || []) {
      try {
        const response = await fetch("https://fcm.googleapis.com/v1/projects/emburn-mes/messages:send", {
          method: "POST", headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
          body: JSON.stringify({ message: { token: job.token,
            notification: { title: "Emburn MES", body: String(job.message).slice(0, 1000) },
            data: { mes_open: "inbox", inbox_id: String(job.inboxId) },
            android: { ttl: "600s", notification: { channel_id: "mes_schedule", tag: String(job.inboxId) } } } })
        });
        if (response.ok) {
          const result = await db.rpc("mes2_android_push_finish", { p_id: job.id, p_result: "sent" });
          if (result.error) failed++; else sent++;
        } else {
          let detail: { error?: { details?: { errorCode?: string }[] } } = {};
          try { detail = await response.json(); } catch { }
          if (response.status === 404 && detail.error?.details?.some(d => d.errorCode === "UNREGISTERED")) {
            const result = await db.rpc("mes2_android_push_finish", { p_id: job.id, p_result: "gone" });
            if (result.error) failed++; else gone++;
          } else failed++;
        }
      } catch { failed++; }
    }
    return Response.json({ sent, gone, failed, discardedExpired: true });
  } catch { return new Response("Dispatch failed", { status: 500 }); }
});
