import { createFileRoute } from "@tanstack/react-router";

// Demo accounts were created once; this public endpoint no longer creates users or assigns roles.
export const Route = createFileRoute("/api/public/demo-setup")({
  server: {
    handlers: {
      POST: async () => Response.json({ ok: false, error: "Disabled" }, { status: 410 }),
    },
  },
});
