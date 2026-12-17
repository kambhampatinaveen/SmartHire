import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  MailWarning,
  Plus,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "@/components/common/ErrorState";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useDashboardSummary } from "@/hooks/use-dashboard";
import { APPLICATION_STATUSES } from "@/types";
import { RecentActivityCard } from "./RecentActivityCard";
import { StatusBreakdownCard } from "./StatusBreakdownCard";
import { UpcomingInterviewsCard } from "./UpcomingInterviewsCard";

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useDashboardSummary();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Overview of your applications, status chart, upcoming interviews, and recent activity."
        actions={
          <>
            <Button
              asChild
              variant="outline"
              className="border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
            >
              <Link to="/email-review">
                <Sparkles className="mr-1.5 size-4 text-[#00d2ff]" aria-hidden="true" />
                Review AI Updates
              </Link>
            </Button>
            <Button asChild className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90">
              <Link to="/applications">
                <Plus className="mr-1.5 size-4" aria-hidden="true" />
                Manage Applications
              </Link>
            </Button>
          </>
        }
      />

      {isLoading ? (
        <LoadingState variant="cards" rows={6} label="Loading dashboard metrics..." />
      ) : isError || !data ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Failed to load dashboard summary."}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          {data.pendingEmailReviews > 0 ? (
            <Alert className="border-[#00d2ff]/35 bg-[#3D81E3]/15 text-white">
              <MailWarning className="size-4 text-[#00d2ff]" aria-hidden="true" />
              <AlertTitle>
                {data.pendingEmailReviews} AI-detected recruitment{" "}
                {data.pendingEmailReviews === 1 ? "email needs" : "emails need"} review
              </AlertTitle>
              <AlertDescription className="mt-1 flex flex-col gap-2 text-white/75 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Confirm, edit, or reject detected status changes before applying them to your tracker.
                </span>
                <Button
                  asChild
                  size="sm"
                  className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                >
                  <Link to="/email-review">Open Email Review</Link>
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <LiquidGlassCard className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/60">Total Applications</span>
                <Briefcase className="size-4 text-[#3D81E3]" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-bold text-white">{data.totalApplications}</p>
              <p className="mt-1 text-xs text-white/50">Active &amp; closed roles</p>
            </LiquidGlassCard>

            <LiquidGlassCard className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/60">Shortlisted</span>
                <Sparkles className="size-4 text-amber-300" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-bold text-white">
                {data.countsByStatus.Shortlisted}
              </p>
              <p className="mt-1 text-xs text-white/50">Advancing to next steps</p>
            </LiquidGlassCard>

            <LiquidGlassCard className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/60">Upcoming Interviews</span>
                <CalendarDays className="size-4 text-[#00d2ff]" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-bold text-white">
                {data.upcomingInterviews.length}
              </p>
              <p className="mt-1 text-xs text-white/50">
                {data.countsByStatus["Interview Scheduled"]} in interview stage
              </p>
            </LiquidGlassCard>

            <LiquidGlassCard className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/60">Offers Received</span>
                <CheckCircle2 className="size-4 text-emerald-400" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-bold text-white">{data.countsByStatus.Offered}</p>
              <p className="mt-1 text-xs text-white/50">
                {data.countsByStatus.Rejected} rejected · {data.countsByStatus.Applied} applied
              </p>
            </LiquidGlassCard>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {APPLICATION_STATUSES.map((status) => (
              <div
                key={status}
                className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 text-center sm:text-left"
              >
                <p className="text-xs font-medium text-white/60">{status}</p>
                <p className="mt-1 text-xl font-bold text-white">
                  {data.countsByStatus[status] ?? 0}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <UpcomingInterviewsCard interviews={data.upcomingInterviews} />
              <RecentActivityCard activities={data.recentActivity} />
            </div>
            <div className="lg:col-span-5">
              <StatusBreakdownCard
                total={data.totalApplications}
                countsByStatus={data.countsByStatus}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
