import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  MailWarning,
  Plus,
  RotateCw,
  Sparkles,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "@/components/common/ErrorState";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useDashboardSummary } from "@/hooks/use-dashboard";
import { useRescanGmail } from "@/hooks/use-settings";
import { APPLICATION_STATUSES } from "@/types";
import { RecentActivityCard } from "./RecentActivityCard";
import { StatusBreakdownCard } from "./StatusBreakdownCard";
import { UpcomingInterviewsCard } from "./UpcomingInterviewsCard";

const BACKFILL_SEEN_STORAGE_KEY = "smarthire:backfill_complete_seen";

function formatResetTime(iso?: string | null): string {
  if (!iso) return "shortly";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "shortly";
  return `at ${parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useDashboardSummary();
  const rescanGmailMutation = useRescanGmail();
  const wasRunningRef = useRef(false);
  const [completionBanner, setCompletionBanner] = useState<{ key: string; found: number } | null>(
    null,
  );

  const health = data?.gmailHealth;
  const backfillStatus = health?.backfillStatus;
  const backfillCompletedAt = health?.backfillCompletedAt;
  const backfillFoundCount = health?.backfillFoundCount ?? 0;

  useEffect(() => {
    if (!health?.connected) {
      wasRunningRef.current = false;
      setCompletionBanner(null);
      return;
    }

    if (backfillStatus === "running") {
      wasRunningRef.current = true;
      setCompletionBanner(null);
      return;
    }

    if (backfillStatus === "completed") {
      const completionKey = backfillCompletedAt || `completed:${backfillFoundCount}`;
      let seenKey: string | null = null;
      try {
        seenKey = window.localStorage.getItem(BACKFILL_SEEN_STORAGE_KEY);
      } catch {
        seenKey = null;
      }

      if (wasRunningRef.current || seenKey !== completionKey) {
        wasRunningRef.current = false;
        setCompletionBanner({ key: completionKey, found: backfillFoundCount });
        try {
          window.localStorage.setItem(BACKFILL_SEEN_STORAGE_KEY, completionKey);
        } catch {
          // ignore storage errors in private browsing
        }
      }
      return;
    }

    wasRunningRef.current = false;
  }, [health?.connected, backfillStatus, backfillCompletedAt, backfillFoundCount]);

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
          {data.gmailHealth?.connectionStatus === "needs_reconnect" ? (
            <Alert variant="destructive" className="border-rose-400/35 bg-rose-500/10 text-rose-100">
              <AlertTriangle className="size-4 text-rose-300" aria-hidden="true" />
              <AlertTitle>Gmail connection expired</AlertTitle>
              <AlertDescription className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Your read-only Gmail access was revoked or expired. Reconnect in Settings to resume background email scanning.
                </span>
                <Button asChild size="sm" className="bg-rose-500 text-white hover:bg-rose-500/90">
                  <Link to="/settings">Reconnect Gmail</Link>
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          {data.gmailHealth?.backfillStatus === "running" ? (
            <Alert className="border-[#3D81E3]/35 bg-[#3D81E3]/10 text-white">
              <Loader2 className="size-4 animate-spin text-[#00d2ff]" aria-hidden="true" />
              <AlertTitle>Scanning previous Gmail messages in the background</AlertTitle>
              <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-white/75">
                <span>
                  Scanned {data.gmailHealth.backfillScannedCount ?? 0} messages · Found{" "}
                  {data.gmailHealth.backfillFoundCount ?? 0} updates
                  {(data.gmailHealth.backfillTotalEstimate ?? 0) >
                  (data.gmailHealth.backfillScannedCount ?? 0)
                    ? ` · ${
                        (data.gmailHealth.backfillTotalEstimate ?? 0) -
                        (data.gmailHealth.backfillScannedCount ?? 0)
                      } estimated remaining`
                    : ""}
                </span>
                <Link to="/settings" className="font-medium text-[#A4F4FD] hover:underline">
                  View progress in Settings →
                </Link>
              </AlertDescription>
            </Alert>
          ) : data.gmailHealth?.backfillStatus === "paused_rate_limit" ? (
            <Alert className="border-sky-400/35 bg-sky-500/10 text-sky-100">
              <Clock className="size-4 text-[#A4F4FD]" aria-hidden="true" />
              <AlertTitle>
                Scan paused: waiting for the AI limit to reset, resuming automatically{" "}
                {formatResetTime(data.gmailHealth.rateLimitResetAt)}
              </AlertTitle>
              <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-100/80">
                <span>
                  Scanned {data.gmailHealth.backfillScannedCount ?? 0} messages · Found{" "}
                  {data.gmailHealth.backfillFoundCount ?? 0} updates · Progress is saved and will resume automatically.
                </span>
                <Link to="/settings" className="font-medium text-[#A4F4FD] hover:underline">
                  View progress in Settings →
                </Link>
              </AlertDescription>
            </Alert>
          ) : data.gmailHealth?.backfillStatus === "failed" ? (
            <Alert
              variant="destructive"
              className="border-amber-400/35 bg-amber-500/10 text-amber-100"
            >
              <AlertTriangle className="size-4 text-amber-300" aria-hidden="true" />
              <AlertTitle>Previous Gmail scan did not finish</AlertTitle>
              <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100/85">
                <span>
                  {data.gmailHealth.lastError ||
                    data.gmailHealth.lastErrorCode ||
                    "The background scan stopped unexpectedly. Progress was saved so retrying will resume without duplicates."}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 border-amber-300/40 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25"
                  disabled={
                    rescanGmailMutation.isPending ||
                    !data.gmailHealth.privacyConsentedAt ||
                    data.gmailHealth.connectionStatus === "needs_reconnect"
                  }
                  onClick={() => rescanGmailMutation.mutate()}
                >
                  <RotateCw
                    className={`mr-1.5 size-3 ${
                      rescanGmailMutation.isPending ? "animate-spin" : ""
                    }`}
                    aria-hidden="true"
                  />
                  {rescanGmailMutation.isPending ? "Retrying..." : "Retry"}
                </Button>
              </AlertDescription>
            </Alert>
          ) : completionBanner && data.gmailHealth?.backfillStatus === "completed" ? (
            <Alert className="border-emerald-400/35 bg-emerald-500/10 text-emerald-100">
              <CheckCircle2 className="size-4 text-emerald-300" aria-hidden="true" />
              <AlertTitle className="flex items-center justify-between gap-2">
                <span>
                  Scan complete: {completionBanner.found} update
                  {completionBanner.found === 1 ? "" : "s"} found
                </span>
                <button
                  type="button"
                  aria-label="Dismiss scan completion message"
                  onClick={() => setCompletionBanner(null)}
                  className="rounded p-1 text-emerald-200/70 transition hover:bg-emerald-500/20 hover:text-emerald-100"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </AlertTitle>
              <AlertDescription className="mt-1 text-xs text-emerald-100/80">
                Finished scanning {data.gmailHealth.backfillScannedCount ?? 0} messages. Incremental 5-minute sync is active for new emails.
              </AlertDescription>
            </Alert>
          ) : null}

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

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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

            <Link to="/job-openings" className="block group">
              <LiquidGlassCard className="h-full p-5 transition-colors group-hover:border-[#00d2ff]/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white/60">Job Openings</span>
                  <BriefcaseBusiness className="size-4 text-[#A4F4FD]" aria-hidden="true" />
                </div>
                <p className="mt-3 text-3xl font-bold text-white">
                  {data.newJobOpeningsCount ?? 0}
                </p>
                <p className="mt-1 text-xs text-[#A4F4FD] group-hover:underline">
                  New verified alerts →
                </p>
              </LiquidGlassCard>
            </Link>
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
