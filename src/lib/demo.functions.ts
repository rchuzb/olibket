import { createServerFn } from "@tanstack/react-start";

const MAX_ACTIVE_DEMOS = 400;

/**
 * Public by design: creates a brand-new throwaway account inside its own synthetic organisation.
 * It never returns or reuses an existing account, so it cannot expose real records.
 */
export const startDemoSession = createServerFn({ method: "POST" }).handler(async () => {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Demo muhiti sozlanmagan");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { createClient } = await import("@supabase/supabase-js");

  // Best-effort clean-up of expired demo environments and their throwaway accounts.
  const purge = await supabaseAdmin.rpc("purge_expired_demo_orgs");
  for (const id of purge.data ?? []) await supabaseAdmin.auth.admin.deleteUser(id);

  const active = await supabaseAdmin.rpc("active_demo_org_count");
  if (active.error || (active.data ?? 0) >= MAX_ACTIVE_DEMOS)
    throw new Error("Demo muhitlari hozir band. Birozdan so‘ng qayta urinib ko‘ring.");

  const email = `demo-${crypto.randomUUID()}@demo.olibket.invalid`;
  const password = `${crypto.randomUUID()}${crypto.randomUUID()}`;
  const created = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error("Demo muhitini yaratib bo‘lmadi");
  const uid = created.data.user.id;
  const seeded = await supabaseAdmin.rpc("provision_demo_org", { p_user: uid });
  const extras = seeded.error ? seeded : await supabaseAdmin.rpc("provision_demo_extras", { p_user: uid });
  if (seeded.error || extras.error) {
    await supabaseAdmin.auth.admin.deleteUser(uid);
    console.error("[demo] provisioning failed", (seeded.error ?? extras.error)?.message);
    throw new Error("Demo muhitini yaratib bo‘lmadi");
  }
  const anon = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await anon.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error("Demo sessiyasini ochib bo‘lmadi");
  return {
    access_token: signed.data.session.access_token,
    refresh_token: signed.data.session.refresh_token,
  };
});
