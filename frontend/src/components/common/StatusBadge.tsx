import {
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Sparkles,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ApplicationStatus } from "@/types";

const STATUS_STYLES: Record<
  ApplicationStatus,
  {
    badge: string;
    icon: typeof CircleDot;
  }
> = {
  Applied: {
    badge: "bg-[#3D81E3]/15 text-[#A4F4FD] border-[#3D81E3]/35",
    icon: CircleDot,
  },
  Shortlisted: {
    badge: "bg-amber-500/15 text-amber-200 border-amber-400/30",
    icon: Sparkles,
  },
  "Interview Scheduled": {
    badge: "bg-[#00d2ff]/15 text-[#A4F4FD] border-[#00d2ff]/40",
    icon: CalendarClock,
  },
  Offered: {
    badge: "bg-emerald-500/15 text-emerald-200 border-emerald-400/35",
    icon: CheckCircle2,
  },
  Rejected: {
    badge: "bg-rose-500/15 text-rose-200 border-rose-400/30",
    icon: XCircle,
  },
};

interface StatusBadgeProps {
  status: ApplicationStatus;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = STATUS_STYLES[status];
  const Icon = config.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        config.badge,
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
