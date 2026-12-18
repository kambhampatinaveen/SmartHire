import { useDeferredValue, useState } from "react";
import {
  Bookmark,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { LoadingState } from "@/components/common/LoadingState";
import { OpenInGmailButton } from "@/components/common/OpenInGmailButton";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useJobOpenings,
  useMarkJobOpeningApplied,
  useUpdateJobOpeningStatus,
} from "@/hooks/use-job-openings";
import { useConnectedGmailEmail } from "@/hooks/use-settings";
import { formatDate } from "@/lib/format";
import { buildGmailMessageUrl, openGmailUrl } from "@/lib/gmail";
import { cn } from "@/lib/utils";
import type { JobOpening, JobOpeningSource } from "@/types";

const SOURCE_LABELS: Record<JobOpeningSource, string> = {
  linkedin: "LinkedIn",
  naukri: "Naukri",
  unstop: "Unstop",
  other: "Platform",
};

const SOURCE_TONE: Record<JobOpeningSource, string> = {
  linkedin: "border-[#00d2ff]/35 bg-[#00d2ff]/10 text-[#A4F4FD]",
  naukri: "border-amber-400/35 bg-amber-500/10 text-amber-200",
  unstop: "border-violet-400/35 bg-violet-500/10 text-violet-200",
  other: "border-white/15 bg-white/5 text-white/75",
};

export function JobOpeningsPage() {
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  const {
    data: openings = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useJobOpenings({
    source: sourceFilter,
    status: statusFilter,
    search: deferredSearch,
  });

  const updateStatusMutation = useUpdateJobOpeningStatus();
  const markAppliedMutation = useMarkJobOpeningApplied();
  const connectedGmailEmail = useConnectedGmailEmail();

  const renderCard = (job: JobOpening) => {
    const isApplied = job.status === "applied";
    const isSaved = job.status === "saved";
    const gmailUrl = buildGmailMessageUrl({
      rfc822MessageId: job.rfc822MessageId,
      threadId: job.gmailThreadId,
      threadVerified: job.gmailThreadVerified,
      connectedEmail: connectedGmailEmail,
    });

    return (
      <LiquidGlassCard
        key={job.id}
        onClick={gmailUrl ? () => openGmailUrl(gmailUrl) : undefined}
        className={cn(
          "flex flex-col justify-between p-5",
          gmailUrl && "cursor-pointer transition-colors hover:border-[#3D81E3]/45 hover:bg-white/[0.04]",
        )}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className={SOURCE_TONE[job.source]}>
                {SOURCE_LABELS[job.source]}
              </Badge>
              {job.status === "new" ? (
                <Badge className="border border-emerald-400/40 bg-emerald-500/15 text-emerald-200">
                  New
                </Badge>
              ) : null}
              {isSaved ? (
                <Badge variant="outline" className="border-amber-400/30 bg-amber-500/10 text-amber-200">
                  Saved
                </Badge>
              ) : null}
              {isApplied ? (
                <Badge variant="outline" className="border-emerald-400/35 bg-emerald-500/15 text-emerald-200">
                  Applied
                </Badge>
              ) : null}
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-white/60">
              <Sparkles className="size-3 text-[#00d2ff]" aria-hidden="true" />
              {Math.round(job.confidenceScore * 100)}%
            </span>
          </div>

          <div>
            <h2 className="text-base font-bold text-white">{job.title}</h2>
            <p className="mt-0.5 text-sm font-medium text-white/80">{job.company}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/60">
            {job.location ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden="true" />
                {job.location}
              </span>
            ) : null}
            {job.postedAt ? <span>Posted {formatDate(job.postedAt)}</span> : null}
            {job.deadlineAt ? (
              <span className="text-amber-300">Deadline {formatDate(job.deadlineAt)}</span>
            ) : null}
          </div>
        </div>

        <div
          className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
            >
              <a
                href={job.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
              >
                Open on site
                <ExternalLink className="ml-1.5 size-3.5" aria-hidden="true" />
              </a>
            </Button>

            <OpenInGmailButton
              rfc822MessageId={job.rfc822MessageId}
              threadId={job.gmailThreadId}
              threadVerified={job.gmailThreadVerified}
              connectedEmail={connectedGmailEmail}
              label={`Open ${job.title} in Gmail`}
              compact
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isApplied ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                  disabled={markAppliedMutation.isPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    markAppliedMutation.mutate(job.id);
                  }}
                >
                  <Check className="mr-1 size-3.5" aria-hidden="true" />
                  Mark as applied
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
                  disabled={updateStatusMutation.isPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateStatusMutation.mutate({
                      id: job.id,
                      status: isSaved ? "new" : "saved",
                    });
                  }}
                >
                  <Bookmark className="mr-1 size-3.5" aria-hidden="true" />
                  {isSaved ? "Unsave" : "Save"}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-white/60 hover:bg-rose-500/10 hover:text-rose-300"
                  disabled={updateStatusMutation.isPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateStatusMutation.mutate({ id: job.id, status: "dismissed" });
                  }}
                  aria-label={`Dismiss ${job.title}`}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </>
            ) : job.applicationId ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
              >
                <Link
                  to={`/applications/${job.applicationId}`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <CheckCircle2 className="mr-1.5 size-3.5" aria-hidden="true" />
                  View Application
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </LiquidGlassCard>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job Openings"
        description="Verified job alerts extracted from LinkedIn, Naukri, and Unstop emails without changing your application statuses."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex max-w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          <Tabs value={sourceFilter} onValueChange={setSourceFilter} className="max-w-full">
            <TabsList className="h-auto w-fit max-w-full flex-wrap justify-start gap-1 border border-white/10 bg-white/[0.03] p-1">
              <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="all">
                All Platforms
              </TabsTrigger>
              <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="linkedin">
                LinkedIn
              </TabsTrigger>
              <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="naukri">
                Naukri
              </TabsTrigger>
              <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="unstop">
                Unstop
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <Tabs value={statusFilter} onValueChange={setStatusFilter} className="max-w-full">
            <TabsList className="h-auto w-fit max-w-full flex-wrap justify-start gap-1 border border-white/10 bg-white/[0.03] p-1">
              <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="all">
                Active
              </TabsTrigger>
              <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="new">
                New
              </TabsTrigger>
              <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="saved">
                Saved
              </TabsTrigger>
              <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="applied">
                Applied
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search role, company, location..."
            className="min-h-[44px] border-white/10 bg-white/[0.03] pl-9 text-white placeholder:text-white/40 sm:min-h-9"
            aria-label="Search job openings"
          />
        </div>
      </div>

      {isLoading ? (
        <LoadingState variant="cards" rows={6} label="Loading verified job openings..." />
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Could not load job openings."}
          onRetry={() => void refetch()}
        />
      ) : openings.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title="No job openings found"
          description="Verified LinkedIn, Naukri, and Unstop job alerts detected from your Gmail inbox will appear here."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {openings.map(renderCard)}
        </div>
      )}
    </div>
  );
}
