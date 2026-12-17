import { Activity, CalendarDays, MailCheck, PlusCircle, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { formatRelativeTime } from "@/lib/format";
import type { ActivityItem } from "@/types";

const ACTIVITY_ICONS: Record<ActivityItem["type"], typeof Activity> = {
  application_added: PlusCircle,
  status_change: RefreshCw,
  interview: CalendarDays,
  email_detected: MailCheck,
};

interface RecentActivityCardProps {
  activities: ActivityItem[];
}

export function RecentActivityCard({ activities }: RecentActivityCardProps) {
  return (
    <LiquidGlassCard className="p-6">
      <div className="pb-5">
        <h2 className="text-base font-semibold text-white">Recent Activity</h2>
        <p className="text-xs text-white/60">Latest status updates, interviews, and AI detections.</p>
      </div>

      {activities.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No recent activity"
          description="Your latest application milestones and AI updates will appear here."
        />
      ) : (
        <ul className="space-y-4">
          {activities.map((item) => {
            const Icon = ACTIVITY_ICONS[item.type] ?? Activity;
            return (
              <li key={item.id} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#3D81E3]/15 text-[#A4F4FD]">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    {item.applicationId ? (
                      <Link
                        to={`/applications/${item.applicationId}`}
                        className="truncate text-sm font-medium text-white hover:text-[#A4F4FD] hover:underline"
                      >
                        {item.title}
                      </Link>
                    ) : (
                      <p className="truncate text-sm font-medium text-white">{item.title}</p>
                    )}
                    <span className="shrink-0 text-xs text-white/50">
                      {formatRelativeTime(item.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-white/60">{item.description}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </LiquidGlassCard>
  );
}
