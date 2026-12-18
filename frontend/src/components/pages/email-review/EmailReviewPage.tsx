import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  MailCheck,
  Pencil,
  RefreshCw,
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
import { StatusBadge } from "@/components/common/StatusBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useConfirmEmailDetection,
  useEditEmailDetection,
  useEmailDetections,
  useRejectEmailDetection,
  useSyncInbox,
} from "@/hooks/use-email-reviews";
import { useConnectedGmailEmail } from "@/hooks/use-settings";
import { formatDateTime } from "@/lib/format";
import { buildGmailMessageUrl, openGmailUrl } from "@/lib/gmail";
import { cn } from "@/lib/utils";
import type { EditDetectionFormValues } from "@/schemas/email-review";
import type { EmailDetection } from "@/types";
import { EditDetectionDialog } from "./EditDetectionDialog";

function ConfidenceBadge({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const tone =
    pct >= 90
      ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
      : pct >= 75
        ? "bg-amber-500/15 text-amber-200 border-amber-400/30"
        : "bg-rose-500/15 text-rose-200 border-rose-400/30";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}
    >
      <Sparkles className="size-3" aria-hidden="true" />
      {pct}% confidence
    </span>
  );
}

export function EmailReviewPage() {
  const { data: detections = [], isLoading, isError, error, refetch } = useEmailDetections();
  const confirmMutation = useConfirmEmailDetection();
  const editMutation = useEditEmailDetection();
  const rejectMutation = useRejectEmailDetection();
  const syncMutation = useSyncInbox();
  const connectedGmailEmail = useConnectedGmailEmail();

  const [editingDetection, setEditingDetection] = useState<EmailDetection | null>(null);

  const pending = detections.filter((d) => d.decision === "pending");
  const reviewed = detections.filter((d) => d.decision !== "pending");

  const handleEditSubmit = async (values: EditDetectionFormValues) => {
    if (!editingDetection) return;
    await editMutation.mutateAsync({
      id: editingDetection.id,
      updates: values,
    });
  };

  const renderCard = (item: EmailDetection) => {
    const isPending = item.decision === "pending";
    const gmailUrl = buildGmailMessageUrl({
      rfc822MessageId: item.rfc822MessageId,
      threadId: item.gmailThreadId,
      threadVerified: item.gmailThreadVerified,
      connectedEmail: connectedGmailEmail,
    });
    return (
      <LiquidGlassCard
        key={item.id}
        onClick={gmailUrl ? () => openGmailUrl(gmailUrl) : undefined}
        className={cn(
          "p-5 sm:p-6",
          gmailUrl && "cursor-pointer transition-colors hover:border-[#3D81E3]/45 hover:bg-white/[0.04]",
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-white">{item.company}</h2>
              <span className="text-sm text-white/60">· {item.role}</span>
            </div>
            <p className="text-xs text-white/60">
              From <span className="font-medium text-white">{item.senderEmail}</span> ·{" "}
              {formatDateTime(item.receivedAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <OpenInGmailButton
              rfc822MessageId={item.rfc822MessageId}
              threadId={item.gmailThreadId}
              threadVerified={item.gmailThreadVerified}
              connectedEmail={connectedGmailEmail}
              label={`Open ${item.company} email in Gmail`}
              compact
            />
            <ConfidenceBadge score={item.confidenceScore} />
            {!isPending ? (
              <Badge
                variant="outline"
                className="border-white/15 bg-white/5 capitalize text-white/80"
              >
                {item.decision}
              </Badge>
            ) : null}
          </div>
        </div>

        <div className="mt-4 space-y-4">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
            <p className="text-sm font-semibold text-white">{item.subject}</p>
            <p className="mt-1 text-sm text-white/60">{item.snippet}</p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                {item.currentStatus ? (
                  <>
                    <StatusBadge status={item.currentStatus} />
                    <ArrowRight className="size-3.5 text-white/45" aria-hidden="true" />
                  </>
                ) : null}
                <StatusBadge status={item.detectedStatus} />
              </div>
              <p className="text-xs text-white/60">{item.aiSummary}</p>
              {item.extractedInterviewAt ? (
                <p className="text-xs font-medium text-[#A4F4FD]">
                  Suggested interview time: {formatDateTime(item.extractedInterviewAt)}
                </p>
              ) : null}
            </div>

            {isPending ? (
              <div
                className="flex flex-wrap items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  type="button"
                  size="sm"
                  className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                  onClick={(e) => {
                    e.stopPropagation();
                    confirmMutation.mutate(item.id);
                  }}
                  disabled={confirmMutation.isPending || rejectMutation.isPending}
                >
                  <Check className="mr-1.5 size-3.5" aria-hidden="true" />
                  Confirm
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingDetection(item);
                  }}
                  disabled={confirmMutation.isPending || rejectMutation.isPending}
                >
                  <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                  onClick={(e) => {
                    e.stopPropagation();
                    rejectMutation.mutate(item.id);
                  }}
                  disabled={confirmMutation.isPending || rejectMutation.isPending}
                >
                  <X className="mr-1.5 size-3.5" aria-hidden="true" />
                  Reject
                </Button>
              </div>
            ) : item.applicationId ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
              >
                <Link
                  to={`/applications/${item.applicationId}`}
                  onClick={(e) => e.stopPropagation()}
                >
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
        title="AI Email Review"
        description="Verify low-confidence or new AI-classified recruitment updates before applying them."
        actions={
          <Button
            type="button"
            variant="outline"
            className="border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
          >
            <RefreshCw
              className={`mr-1.5 size-4 ${syncMutation.isPending ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {syncMutation.isPending ? "Syncing Gmail..." : "Sync Gmail Now"}
          </Button>
        }
      />

      {syncMutation.isError ? (
        <Alert
          variant="destructive"
          role="alert"
          className="border-rose-500/35 bg-rose-500/10 text-rose-200"
        >
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>
            {syncMutation.error instanceof Error
              ? syncMutation.error.message
              : "Could not sync Gmail inbox."}
          </AlertDescription>
        </Alert>
      ) : null}

      {isLoading ? (
        <LoadingState variant="cards" rows={3} label="Loading detected email updates..." />
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Could not load email detections."}
          onRetry={() => void refetch()}
        />
      ) : (
        <Tabs defaultValue="pending" className="space-y-4">
          <TabsList className="h-auto w-fit max-w-full flex-wrap justify-start gap-1 border border-white/10 bg-white/[0.03] p-1">
            <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="pending">
              Pending Review ({pending.length})
            </TabsTrigger>
            <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="reviewed">
              History ({reviewed.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="space-y-4">
            {pending.length === 0 ? (
              <EmptyState
                icon={MailCheck}
                title="No pending email updates"
                description="Connect Gmail in Settings or click Sync Gmail Now to check for new recruitment updates."
                action={
                  <Button
                    asChild
                    variant="outline"
                    className="border-white/15 bg-white/5 text-white hover:bg-white/10"
                  >
                    <Link to="/settings">Manage Gmail Connection</Link>
                  </Button>
                }
              />
            ) : (
              pending.map(renderCard)
            )}
          </TabsContent>

          <TabsContent value="reviewed" className="space-y-4">
            {reviewed.length === 0 ? (
              <EmptyState
                icon={MailCheck}
                title="No review history yet"
                description="Confirmed, edited, and rejected email detections will appear here."
              />
            ) : (
              reviewed.map(renderCard)
            )}
          </TabsContent>
        </Tabs>
      )}

      <EditDetectionDialog
        detection={editingDetection}
        open={Boolean(editingDetection)}
        onOpenChange={(open) => {
          if (!open) setEditingDetection(null);
        }}
        isSubmitting={editMutation.isPending}
        onSubmit={handleEditSubmit}
      />
    </div>
  );
}
