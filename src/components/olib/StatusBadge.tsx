import { AlertTriangle, CheckCircle2, CircleHelp, Clock, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type HouseStatus = "red" | "yellow" | "green" | "gray" | "disputed";
const map: Record<HouseStatus, { label: string; cls: string; Icon: typeof Trash2 }> = {
  red: { label: "Chiqindi bor", cls: "bg-status-red-soft text-status-red border-status-red/30", Icon: Trash2 },
  yellow: { label: "Tasdiq kutilmoqda", cls: "bg-status-yellow-soft text-status-yellow border-status-yellow/30", Icon: Clock },
  green: { label: "Olib ketilgani tasdiqlandi", cls: "bg-status-green-soft text-status-green border-status-green/30", Icon: CheckCircle2 },
  gray: { label: "Ma’lumot yo‘q", cls: "bg-status-gray-soft text-status-gray border-status-gray/30", Icon: CircleHelp },
  disputed: { label: "E’tiroz mavjud", cls: "bg-status-warn-soft text-status-warn border-status-warn/40 border-dashed", Icon: AlertTriangle },
};
export const statusLabel = (s: HouseStatus) => map[s].label;

export function StatusBadge({ status, className, size = "sm" }: { status: HouseStatus; className?: string; size?: "sm" | "lg" }) {
  const { label, cls, Icon } = map[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border font-medium", size === "lg" ? "px-3 py-1.5 text-sm" : "px-2 py-0.5 text-xs", cls, className)}>
      <Icon className={size === "lg" ? "size-4" : "size-3.5"} aria-hidden />
      {label}
    </span>
  );
}

/** Derive a household's visible status from its latest request and collection event. */
export function deriveStatus(opts: {
  activeRequestStatus: string | null;
  latestEventResponse: string | null;
  hasOpenDispute: boolean;
}): HouseStatus {
  if (opts.hasOpenDispute || opts.activeRequestStatus === "disputed") return "disputed";
  if (opts.activeRequestStatus === "awaiting_confirmation" || opts.latestEventResponse === "pending") return "yellow";
  if (opts.activeRequestStatus === "open" || opts.activeRequestStatus === "assigned") return "red";
  if (opts.latestEventResponse === "confirmed") return "green";
  return "gray";
}
