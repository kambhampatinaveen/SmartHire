import { useEffect, useState } from "react";
import {
  Building2,
  Calendar,
  Check,
  ExternalLink,
  Mail,
  MapPin,
  Maximize2,
  Pencil,
  Save,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { Link } from "react-router-dom";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useApplication, useUpdateApplication } from "@/hooks/use-applications";
import { useConnectedGmailEmail } from "@/hooks/use-settings";
import { formatDate, formatDateTime } from "@/lib/format";
import { buildGmailMessageUrl, openGmailUrl } from "@/lib/gmail";
import { cn } from "@/lib/utils";
import { APPLICATION_STATUSES, type Application, type ApplicationStatus } from "@/types";

interface ApplicationDetailsPanelProps {
  applicationId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (app: Application) => void;
  onDelete: (app: Application) => void;
}

export function ApplicationDetailsPanel({
  applicationId,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: ApplicationDetailsPanelProps) {
  const { data: application, isLoading } = useApplication(
    open && applicationId ? applicationId : undefined,
  );
  const updateMutation = useUpdateApplication();
  const connectedGmailEmail = useConnectedGmailEmail();

  const [notesDraft, setNotesDraft] = useState("");
  const [notesSaved, setNotesSaved] = useState(false);

  useEffect(() => {
    if (application) {
      setNotesDraft(application.notes);
      setNotesSaved(false);
    }
  }, [application]);

  const handleStatusChange = async (nextStatus: ApplicationStatus) => {
    if (!application) return;
    await updateMutation.mutateAsync({
      id: application.id,
      input: { status: nextStatus },
    });
  };

  const handleSaveNotes = async () => {
    if (!application) return;
    await updateMutation.mutateAsync({
      id: application.id,
      input: { notes: notesDraft },
    });
    setNotesSaved(true);
    setTimeout(() => setNotesSaved(false), 2000);
  };

  const sortedTimeline = application
    ? [...application.timeline].sort(
        (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
      )
    : [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto border-white/10 bg-[#0e1014]/95 p-0 text-white backdrop-blur-xl sm:max-w-xl"
      >
        {isLoading || !application ? (
          <div className="p-6">
            <SheetHeader>
              <SheetTitle className="text-white">Loading application...</SheetTitle>
              <SheetDescription className="text-white/60">
                Fetching timeline, related emails, and notes.
              </SheetDescription>
            </SheetHeader>
          </div>
        ) : (
          <div className="flex flex-col gap-6 p-6">
            <SheetHeader className="space-y-3 text-left">
              <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
                <StatusBadge status={application.status} />
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs text-white/70 hover:bg-white/10 hover:text-white"
                >
                  <Link to={`/applications/${application.id}`}>
                    <Maximize2 className="mr-1.5 size-3.5" aria-hidden="true" />
                    Full page
                  </Link>
                </Button>
              </div>
              <SheetTitle className="text-xl font-bold text-white">
                {application.role}
              </SheetTitle>
              <SheetDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/60">
                <span className="inline-flex items-center gap-1.5 font-medium text-white">
                  <Building2 className="size-3.5 text-[#00d2ff]" aria-hidden="true" />
                  {application.company}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden="true" />
                  {application.location} ({application.workMode})
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3.5" aria-hidden="true" />
                  Applied {formatDate(application.appliedDate)}
                </span>
              </SheetDescription>
            </SheetHeader>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={application.status}
                onValueChange={(v) => void handleStatusChange(v as ApplicationStatus)}
                disabled={updateMutation.isPending}
              >
                <SelectTrigger
                  className="w-[185px] border-white/15 bg-white/[0.03] text-white"
                  aria-label="Update application status"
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
                onClick={() => onEdit(application)}
              >
                <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
                Edit
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                onClick={() => onDelete(application)}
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

            {/* Metadata */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="text-white/50">Compensation</span>
                  <p className="mt-0.5 font-medium text-white">
                    {application.salaryRange || "Not specified"}
                  </p>
                </div>
                <div>
                  <span className="text-white/50">Recruiter</span>
                  <p className="mt-0.5 flex items-center gap-1 font-medium text-white">
                    <User className="size-3 text-white/50" aria-hidden="true" />
                    {application.recruiterName || "Not listed"}
                  </p>
                  {application.recruiterEmail ? (
                    <a
                      href={`mailto:${application.recruiterEmail}`}
                      className="text-[#A4F4FD] hover:underline"
                    >
                      {application.recruiterEmail}
                    </a>
                  ) : null}
                </div>
              </div>
              {application.jobUrl ? (
                <>
                  <Separator className="my-3 bg-white/10" />
                  <a
                    href={application.jobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-[#A4F4FD] hover:underline"
                  >
                    Open job posting
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                </>
              ) : null}
            </div>

            {/* Notes */}
            <div className="space-y-2.5">
              <Label htmlFor="panel-notes" className="text-sm font-semibold text-white">
                Notes
              </Label>
              <Textarea
                id="panel-notes"
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Write interview prep, follow-up dates, or referrals..."
                className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/35"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-emerald-300">
                  {notesSaved ? (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Check className="size-3.5" aria-hidden="true" />
                      Saved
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

            <Separator className="bg-white/10" />

            {/* Related Emails */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white">Related Emails</h3>
              {application.relatedEmails.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 p-4 text-xs text-white/50">
                  No recruitment emails linked to this role yet.
                </p>
              ) : (
                <div className="space-y-2.5">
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
                          "rounded-xl border border-white/10 bg-white/[0.02] p-3.5",
                          emailGmailUrl &&
                            "cursor-pointer transition-colors hover:border-[#3D81E3]/45 hover:bg-white/[0.04]",
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white">{email.subject}</p>
                            <p className="text-[11px] text-white/50">
                              <Mail className="mr-1 inline size-3" aria-hidden="true" />
                              {email.from} · {formatDateTime(email.receivedAt)}
                            </p>
                          </div>
                          <div
                            className="flex flex-wrap items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {email.confidenceScore !== undefined ? (
                              <Badge
                                variant="outline"
                                className="border-[#00d2ff]/35 bg-[#00d2ff]/10 text-[10px] text-[#A4F4FD]"
                              >
                                <Sparkles className="mr-1 size-2.5" aria-hidden="true" />
                                {Math.round(email.confidenceScore * 100)}%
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
                        <p className="mt-2 text-xs text-white/70">{email.snippet}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Timeline */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white">Timeline</h3>
              {sortedTimeline.length === 0 ? (
                <p className="text-xs text-white/50">No timeline entries yet.</p>
              ) : (
                <ol className="relative space-y-4 border-l border-white/15 pl-4">
                  {sortedTimeline.map((event) => (
                    <li key={event.id} className="relative">
                      <span
                        className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-[#00d2ff] ring-4 ring-[#0e1014]"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <p className="text-xs font-semibold text-white">{event.title}</p>
                        <time className="text-[11px] text-white/50">
                          {formatDateTime(event.occurredAt)}
                        </time>
                      </div>
                      <p className="mt-0.5 text-xs text-white/60">{event.description}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
