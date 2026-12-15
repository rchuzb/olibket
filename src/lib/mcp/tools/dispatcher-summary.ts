import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { supabaseForUser } from "../supabase";
export default defineTool({
  name: "get_dispatcher_summary", title: "Read dispatcher operational counts",
  description: "Read the existing dispatcher-only aggregate counts; includes real and synthetic demonstration activity, not confirmed savings.",
  inputSchema: {}, annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    const { data, error } = await supabaseForUser(ctx).rpc("dispatcher_summary").abortSignal(ctx.signal);
    if (error) throw new ToolError("The dispatcher summary requires a dispatcher account and could not be read.");
    return { content: [{ type: "text", text: JSON.stringify({ summary: data, data_note: "Includes real and DEMO activity. Counts use the application's existing operational definitions.", timezone: "Asia/Tashkent" }) }] };
  },
});