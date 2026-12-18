import { CalendarPlus, Clock, Video } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { Button } from "@/components/ui/button";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import { formatDateTime } from "@/lib/format";
import type { Interview } from "@/types";

interface UpcomingInterviewsCardProps {
  interviews: Interview[];
}

export function UpcomingInterviewsCard({ interviews }: UpcomingInterviewsCardProps) {
  return (
    <LiquidGlassCard className="p-6">
      <div className="flex items-center justify-between gap-2 pb-5">
        <div>
          <h2 className="text-base font-semibold text-white">Upcoming Interviews</h2>
          <p className="text-xs text-white/60">Next scheduled rounds and calendar export.</p>
        </div>
        <Link to="/interviews" className="text-xs font-medium text-[#A4F4FD] hover:underline">
          All interviews
        </Link>
      </div>

      {interviews.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No upcoming interviews"
          description="Scheduled interviews will show up here with Google Calendar links."
        />
      ) : (
        <div className="space-y-3">
          {interviews.slice(0, 4).map((iv) => (
            <div
              key={iv.id}
              className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/applications/${iv.applicationId}`}
                    className="text-sm font-semibold text-white hover:text-[#A4F4FD] hover:underline"
                  >
                    {iv.company}
                  </Link>
                  <span className="text-xs text-white/60">· {iv.round}</span>
                </div>
                <p className="text-xs text-white/60">{iv.role}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-white/60">
                  <span className="text-[#A4F4FD]">{formatDateTime(iv.scheduledAt)}</span>
                  <span className="inline-flex items-center gap-1">
                    <Video className="size-3.5" aria-hidden="true" />
                    {iv.locationOrPlatform}
                  </span>
                </div>
              </div>

              <Button
                asChild
                variant="outline"
                size="sm"
                className="shrink-0 border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
              >
                <a href={buildGoogleCalendarUrl(iv)} target="_blank" rel="noopener noreferrer">
                  <CalendarPlus className="mr-1.5 size-3.5" aria-hidden="true" />
                  Add to Google Calendar
                </a>
              </Button>
            </div>
          ))}
        </div>
      )}
    </LiquidGlassCard>
  );
}
