import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listRoutes from "./tools/list-routes";
import listRequests from "./tools/list-requests";
import dispatcherSummary from "./tools/dispatcher-summary";
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";
export default defineMcp({
  name: "olibket", title: "Olibket", version: "0.1.0",
  instructions: "Read OlibKet collection routes, waste requests and dispatcher counts using the connected account's existing permissions. Tools never change data or schedule services. Preserve DEMO labels, use Asia/Tashkent time, and distinguish estimates from completed service. Paginate lists using next_before_id; IDs sort descending, not by creation time.",
  auth: auth.oauth.issuer({ issuer: `https://${projectRef}.supabase.co/auth/v1`, acceptedAudiences: "authenticated", requireOAuthClientClaim: true }),
  tools: [listRoutes, listRequests, dispatcherSummary],
});