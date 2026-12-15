import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";
export default defineTool({
  name: "list_routes", title: "List permitted collection routes",
  description: "Read up to 50 collection routes visible to the connected account, sorted by descending ID; demo records are explicitly labeled.",
  inputSchema: { before_id: z.string().uuid().optional().describe("Continue after the last route ID returned by the previous page.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ before_id }, ctx) => {
    let query = supabaseForUser(ctx).from("routes").select("id,route_number,status,planned_start_at,planned_end_at,is_demo").order("id", { ascending: false }).limit(50).abortSignal(ctx.signal);
    if (before_id) query = query.lt("id", before_id);
    const { data, error } = await query;
    if (error) throw new ToolError("Routes could not be read. Check your account permissions and retry.");
    const routes = (data ?? []).map(r => ({ id: r.id, route_number: r.route_number, status: r.status, planned_start_at: r.planned_start_at, planned_end_at: r.planned_end_at, is_demo: r.is_demo }));
    return { content: [{ type: "text", text: JSON.stringify({ routes, next_before_id: routes.length === 50 ? routes.at(-1)?.id : null, timezone: "Asia/Tashkent" }) }] };
  },
});