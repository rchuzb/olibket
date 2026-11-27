import { createFileRoute } from "@tanstack/react-router";

// One-time creation of the documented synthetic demo accounts.
// Refuses to run once a dispatcher exists, so it cannot reset or take over accounts later.
const PASSWORD = "OlibKet-demo-2026";

export const Route = createFileRoute("/api/public/demo-setup")({
  server: {
    handlers: {
      POST: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { count } = await supabaseAdmin.from("user_roles").select("id", { count: "exact", head: true }).eq("role", "dispatcher");
        if ((count ?? 0) > 0) return Response.json({ ok: false, error: "Demo accounts already exist" }, { status: 409 });

        const { data: households } = await supabaseAdmin
          .from("households").select("id, house_number, streets!inner(is_demo)").eq("streets.is_demo", true);
        const accounts: { email: string; name: string; role: "dispatcher" | "driver" | "household"; household?: string }[] = [
          { email: "dispetcher@olibket.demo", name: "Dilnoza Dispetcher (demo)", role: "dispatcher" },
          { email: "haydovchi@olibket.demo", name: "Botir Haydovchi (demo)", role: "driver" },
          ...(households ?? []).map((h) => ({
            email: `uy${h.house_number}@olibket.demo`, name: `${h.house_number}-xonadon (demo)`, role: "household" as const, household: h.id,
          })),
        ];
        const created: string[] = [];
        for (const a of accounts) {
          const { data, error } = await supabaseAdmin.auth.admin.createUser({
            email: a.email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: a.name },
          });
          if (error || !data.user) return Response.json({ ok: false, error: `Failed for ${a.email}` }, { status: 500 });
          const id = data.user.id;
          await supabaseAdmin.from("profiles").upsert({ id, full_name: a.name });
          await supabaseAdmin.from("user_roles").insert({ user_id: id, role: a.role });
          if (a.household) await supabaseAdmin.from("household_members").insert({ household_id: a.household, user_id: id });
          created.push(a.email);
        }
        return Response.json({ ok: true, created });
      },
    },
  },
});
