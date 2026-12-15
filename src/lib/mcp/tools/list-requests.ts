import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";
export default defineTool({
  name: "list_waste_requests", title: "List permitted waste requests",
  description: "Read up to 50 waste requests allowed by the connected account's permissions; demo records are explicitly labeled.",
  inputSchema: { before_id: z.string().uuid().optional().describe("Continue after the last request ID returned by the previous page.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ before_id }, ctx) => {
    let query = supabaseForUser(ctx).from("waste_requests").select("id,status,created_at,assigned_route_id,is_demo").order("id", { ascending: false }).limit(50).abortSignal(ctx.signal);
    if (before_id) query = query.lt("id", before_id);
    const { data, error } = await query;
    if (error) throw new ToolError("Waste requests could not be read. Check your account permissions and retry.");
    const requests = (data ?? []).map(r => ({ id: r.id, status: r.status, created_at: r.created_at, route_id: r.assigned_route_id, is_demo: r.is_demo }));
    return { content: [{ type: "text", text: JSON.stringify({ requests, next_before_id: requests.length === 50 ? requests.at(-1)?.id : null, timezone: "Asia/Tashkent" }) }] };
  },
});