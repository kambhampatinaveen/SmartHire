import { Link } from "react-router-dom";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { StatusBadge } from "@/components/common/StatusBadge";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/types";

const STATUS_BAR_COLORS: Record<ApplicationStatus, string> = {
  Applied: "bg-[#3D81E3]",
  Shortlisted: "bg-amber-400",
  "Interview Scheduled": "bg-[#00d2ff]",
  Offered: "bg-emerald-400",
  Rejected: "bg-rose-400",
};

interface StatusBreakdownCardProps {
  total: number;
  countsByStatus: Record<ApplicationStatus, number>;
}

export function StatusBreakdownCard({ total, countsByStatus }: StatusBreakdownCardProps) {
  return (
    <LiquidGlassCard className="p-6">
      <div className="flex items-center justify-between gap-2 pb-5">
        <div>
          <h2 className="text-base font-semibold text-white">Status Distribution</h2>
          <p className="text-xs text-white/60">Pipeline across all 5 recruitment stages.</p>
        </div>
        <Link to="/applications" className="text-xs font-medium text-[#A4F4FD] hover:underline">
          View all
        </Link>
      </div>

      <div className="space-y-4">
        {APPLICATION_STATUSES.map((status) => {
          const count = countsByStatus[status] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;

          return (
            <div key={status} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <StatusBadge status={status} />
                <span className="font-medium text-white">
                  {count}{" "}
                  <span className="text-xs font-normal text-white/50">({pct}%)</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${STATUS_BAR_COLORS[status]}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </LiquidGlassCard>
  );
}
