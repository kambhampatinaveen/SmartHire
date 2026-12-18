import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  ExternalLink,
  Mail,
  MapPin,
  Pencil,
  Save,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { LoadingState } from "@/components/common/LoadingState";
import { OpenInGmailButton } from "@/components/common/OpenInGmailButton";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  useApplication,
  useDeleteApplication,
  useUpdateApplication,
} from "@/hooks/use-applications";
import { useConnectedGmailEmail } from "@/hooks/use-settings";
import { formatDate, formatDateTime } from "@/lib/format";
import { buildGmailMessageUrl, openGmailUrl } from "@/lib/gmail";
import { cn } from "@/lib/utils";
import type { ApplicationFormValues } from "@/schemas/application";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/types";
import { ApplicationFormDialog } from "./ApplicationFormDialog";

export function ApplicationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: application, isLoading, isError, error, refetch } = useApplication(id);
  const connectedGmailEmail = useConnectedGmailEmail();
  const updateMutation = useUpdateApplication();
  const deleteMutation = useDeleteApplication();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [notesSaved, setNotesSaved] = useState(false);

  useEffect(() => {
    if (application) {
      setNotesDraft(application.notes);
    }
  }, [application]);

  if (isLoading) {
    return <LoadingState variant="detail" label="Loading application details..." />;
  }

  if (isError || !application) {
    return (
      <div className="space-y-4">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="text-white/70 hover:bg-white/10 hover:text-white"
        >
          <Link to="/applications">
            <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
            Back to Applications
          </Link>
        </Button>
        <ErrorState
          title="Application unavailable"
          message={error instanceof Error ? error.message : "Could not find this application."}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const handleQuickStatusChange = async (nextStatus: ApplicationStatus) => {
    await updateMutation.mutateAsync({
      id: application.id,
      input: { status: nextStatus },
    });
  };

  const handleEditSubmit = async (values: ApplicationFormValues) => {
    await updateMutation.mutateAsync({ id: application.id, input: values });
  };

  const handleSaveNotes = async () => {
    await updateMutation.mutateAsync({
      id: application.id,
      input: { notes: notesDraft },
    });
    setNotesSaved(true);
    setTimeout(() => setNotesSaved(false), 2000);
  };

  const handleDelete = async () => {
    await deleteMutation.mutateAsync(application.id);
    navigate("/applications", { replace: true });
  };

  const sortedTimeline = [...application.timeline].sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  );

  return (
    <div className="space-y-6">
      <div>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 mb-3 text-white/70 hover:bg-white/10 hover:text-white"
        >
          <Link to="/applications">
            <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
            Back to Applications
          </Link>
        </Button>

        <LiquidGlassCard className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-white">
                {application.role}
              </h1>
              <StatusBadge status={application.status} />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/60">
              <span className="inline-flex items-center gap-1.5 font-medium text-white">
                <Building2 className="size-4 text-[#00d2ff]" aria-hidden="true" />
                {application.company}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4" aria-hidden="true" />
                {application.location} ({application.workMode})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="size-4" aria-hidden="true" />
                Applied {formatDate(application.appliedDate)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={application.status}
              onValueChange={(v) => void handleQuickStatusChange(v as ApplicationStatus)}
              disabled={updateMutation.isPending}
            >
              <SelectTrigger
                className="w-[185px] border-white/15 bg-white/[0.03] text-white"
                aria-label="Change application status"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-white/10 bg-[#14161b] text-white">
                {APPLICATION_STATUSES.map((st) => (
                  <SelectItem key={st} value={st}>
                    {st}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
              Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="mr-1.5 size-3.5" aria-hidden="true" />
              Delete
            </Button>

            <OpenInGmailButton
              rfc822MessageId={application.rfc822MessageId}
              threadId={application.gmailThreadId}
              threadVerified={application.gmailThreadVerified}
              connectedEmail={connectedGmailEmail}
              label={`Open latest ${application.company} email in Gmail`}
            />
          </div>
        </LiquidGlassCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <LiquidGlassCard className="p-6">
            <h2 className="text-base font-semibold text-white">Application Timeline</h2>
            <p className="mt-1 text-xs text-white/60">
              Chronological history of manual updates and AI-detected email events.
            </p>

            <div className="mt-5">
              {sortedTimeline.length === 0 ? (
                <EmptyState
                  title="No timeline events"
                  description="Updates to this application will appear here."
                />
              ) : (
                <ol className="relative space-y-6 border-l border-white/15 pl-5">
                  {sortedTimeline.map((event) => (
                    <li key={event.id} className="relative">
                      <span
                        className="absolute -left-[25px] top-1 size-2.5 rounded-full bg-[#00d2ff] ring-4 ring-[#0c0c0c]"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-white">{event.title}</p>
                          <Badge
                            variant="outline"
                            className="border-white/15 bg-white/5 text-[11px] text-white/75"
                          >
                            {event.source === "ai_email"
                              ? "AI Email"
                              : event.source === "manual"
                                ? "Manual"
                                : "System"}
                          </Badge>
                        </div>
                        <time className="text-xs text-white/50">
                          {formatDateTime(event.occurredAt)}
                        </time>
                      </div>
                      <p className="mt-1 text-sm text-white/60">{event.description}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </LiquidGlassCard>

          <LiquidGlassCard className="p-6">
            <h2 className="text-base font-semibold text-white">Related Emails</h2>
            <p className="mt-1 text-xs text-white/60">
              Recruitment messages linked to this role from your connected inbox.
            </p>

            <div className="mt-5">
              {application.relatedEmails.length === 0 ? (
                <EmptyState
                  icon={Mail}
                  title="No linked emails yet"
                  description="When SmartHire detects recruiter emails for this company, they will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {application.relatedEmails.map((email) => {
                    const emailGmailUrl = buildGmailMessageUrl({
                      rfc822MessageId: email.rfc822MessageId,
                      threadId: email.gmailThreadId,
                      threadVerified: email.gmailThreadVerified,
                      connectedEmail: connectedGmailEmail,
                    });
                    return (
                      <div
                        key={email.id}
                        onClick={emailGmailUrl ? () => openGmailUrl(emailGmailUrl) : undefined}
                        className={cn(
                          "rounded-xl border border-white/10 bg-white/[0.02] p-4",
                          emailGmailUrl &&
                            "cursor-pointer transition-colors hover:border-[#3D81E3]/45 hover:bg-white/[0.04]",
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-white">{email.subject}</p>
                            <p className="text-xs text-white/50">
                              From {email.from} · {formatDateTime(email.receivedAt)}
                            </p>
                          </div>
                          <div
                            className="flex flex-wrap items-center gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {email.confidenceScore !== undefined ? (
                              <Badge
                                variant="outline"
                                className="gap-1 border-[#00d2ff]/35 bg-[#00d2ff]/10 text-xs text-[#A4F4FD]"
                              >
                                <Sparkles className="size-3" aria-hidden="true" />
                                {Math.round(email.confidenceScore * 100)}% AI confidence
                              </Badge>
                            ) : null}
                            <OpenInGmailButton
                              rfc822MessageId={email.rfc822MessageId}
                              threadId={email.gmailThreadId}
                              threadVerified={email.gmailThreadVerified}
                              connectedEmail={connectedGmailEmail}
                              label={`Open ${email.subject} in Gmail`}
                              compact
                            />
                          </div>
                        </div>
                        <p className="mt-2 text-sm text-white/70">{email.snippet}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </LiquidGlassCard>
        </div>

        <div className="space-y-6">
          <LiquidGlassCard className="p-6">
            <h2 className="text-base font-semibold text-white">Role Details</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-white/60">Compensation</span>
                <span className="font-medium text-white">
                  {application.salaryRange || "Not specified"}
                </span>
              </div>
              <Separator className="bg-white/10" />
              <div className="flex justify-between gap-2">
                <span className="text-white/60">Last updated</span>
                <span className="font-medium text-white">
                  {formatDate(application.updatedAt)}
                </span>
              </div>
              <Separator className="bg-white/10" />
              <div className="space-y-1">
                <span className="text-white/60">Recruiter</span>
                <div className="flex items-center gap-1.5 font-medium text-white">
                  <User className="size-3.5 text-white/50" aria-hidden="true" />
                  <span>{application.recruiterName || "Not listed"}</span>
                </div>
                {application.recruiterEmail ? (
                  <a
                    href={`mailto:${application.recruiterEmail}`}
                    className="block text-xs text-[#A4F4FD] hover:underline"
                  >
                    {application.recruiterEmail}
                  </a>
                ) : null}
              </div>
              {application.jobUrl ? (
                <>
                  <Separator className="bg-white/10" />
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="w-full border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
                  >
                    <a href={application.jobUrl} target="_blank" rel="noopener noreferrer">
                      Open Job Posting
                      <ExternalLink className="ml-1.5 size-3.5" aria-hidden="true" />
                    </a>
                  </Button>
                </>
              ) : null}
            </div>
          </LiquidGlassCard>

          <LiquidGlassCard className="p-6">
            <h2 className="text-base font-semibold text-white">Notes</h2>
            <p className="mt-1 text-xs text-white/60">
              Keep prep checklists, interview feedback, and follow-up reminders.
            </p>
            <div className="mt-4 space-y-3">
              <Label htmlFor="detail-notes" className="sr-only">
                Application notes
              </Label>
              <Textarea
                id="detail-notes"
                rows={6}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Write notes for your next round..."
                className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/35"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-emerald-300">
                  {notesSaved ? (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Check className="size-3.5" aria-hidden="true" />
                      Notes saved
                    </span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  size="sm"
                  className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                  onClick={handleSaveNotes}
                  disabled={updateMutation.isPending || notesDraft === application.notes}
                >
                  <Save className="mr-1.5 size-3.5" aria-hidden="true" />
                  Save notes
                </Button>
              </div>
            </div>
          </LiquidGlassCard>
        </div>
      </div>

      <ApplicationFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        application={application}
        isSubmitting={updateMutation.isPending}
        onSubmit={handleEditSubmit}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete application"
        description={`Remove ${application.role} at ${application.company}? This action cannot be undone.`}
        confirmLabel="Delete"
        destructive
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  );
}
