import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { datasetSchema } from "@/lib/copilot";
export function useCopilot() {
  return useQuery({
    queryKey: ["copilot"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("ai_dispatch_dataset");
      if (error) throw error;
      return datasetSchema.parse(data);
    },
  });
}
export function useCopilotRefresh() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["copilot"] });
    qc.invalidateQueries({ queryKey: ["disp-routes"] });
    qc.invalidateQueries({ queryKey: ["disp-summary"] });
    qc.invalidateQueries({ queryKey: ["demand"] });
  };
}
