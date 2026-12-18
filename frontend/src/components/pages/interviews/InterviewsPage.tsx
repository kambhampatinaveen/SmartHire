import { useState } from "react";
import {
  CalendarCheck,
  CalendarPlus,
  Check,
  Clock,
  ExternalLink,
  Plus,
  UserCheck,
  Video,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useApplications } from "@/hooks/use-applications";
import {
  useCreateInterview,
  useInterviews,
  useMarkInterviewCompleted,
} from "@/hooks/use-interviews";
import { useConnectedGmailEmail } from "@/hooks/use-settings";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import { formatDateTime } from "@/lib/format";
import { buildGmailMessageUrl, openGmailUrl } from "@/lib/gmail";
import { cn } from "@/lib/utils";
import type { Interview } from "@/types";

export function InterviewsPage() {
  const { data, isLoading, isError, error, refetch } = useInterviews();
  const { data: applications = [] } = useApplications();
  const createMutation = useCreateInterview();
  const completeMutation = useMarkInterviewCompleted();
  const connectedGmailEmail = useConnectedGmailEmail();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [applicationId, setApplicationId] = useState("");
  const [round, setRound] = useState("Technical Screen");
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [format, setFormat] = useState<"Video Call" | "Phone Screen" | "On-site">("Video Call");
  const [locationOrPlatform, setLocationOrPlatform] = useState("Google Meet");
  const [meetingLink, setMeetingLink] = useState("");
  const [interviewer, setInterviewer] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const handleOpenSchedule = () => {
    setFormError(null);
    if (!applicationId && applications.length > 0) {
      setApplicationId(applications[0].id);
    }
    setDialogOpen(true);
  };

  const handleCreateInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!applicationId || !round.trim() || !scheduledAt) {
      setFormError("Select an application, round name, and interview date/time.");
      return;
    }
    try {
      await createMutation.mutateAsync({
        applicationId,
        round: round.trim(),
        scheduledAt: new Date(scheduledAt).toISOString(),
        durationMinutes,
        format,
        locationOrPlatform: locationOrPlatform.trim() || "Google Meet",
        meetingLink: meetingLink.trim() || undefined,
        interviewer: interviewer.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setDialogOpen(false);
      setMeetingLink("");
      setInterviewer("");
      setNotes("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not schedule interview.");
    }
  };

  const renderInterviewCard = (interview: Interview, isUpcoming: boolean) => {
    const gmailUrl = buildGmailMessageUrl({
      rfc822MessageId: interview.rfc822MessageId,
      threadId: interview.gmailThreadId,
      threadVerified: interview.gmailThreadVerified,
      connectedEmail: connectedGmailEmail,
    });
    return (
      <LiquidGlassCard
        key={interview.id}
        onClick={gmailUrl ? () => openGmailUrl(gmailUrl) : undefined}
        className={cn(
          "p-5 sm:p-6",
          gmailUrl && "cursor-pointer transition-colors hover:border-[#3D81E3]/45 hover:bg-white/[0.04]",
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-white">
                <Link
                  to={`/applications/${interview.applicationId}`}
                  onClick={(e) => e.stopPropagation()}
                  className="hover:text-[#A4F4FD] hover:underline"
                >
                  {interview.company}
                </Link>
              </h2>
              <Badge
                variant="outline"
                className={
                  isUpcoming
                    ? "border-[#00d2ff]/40 bg-[#00d2ff]/15 text-[#A4F4FD]"
                    : "border-white/15 bg-white/5 text-white/70"
                }
              >
                {interview.round}
              </Badge>
            </div>
            <p className="text-sm text-white/60">{interview.role}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <OpenInGmailButton
              rfc822MessageId={interview.rfc822MessageId}
              threadId={interview.gmailThreadId}
              threadVerified={interview.gmailThreadVerified}
              connectedEmail={connectedGmailEmail}
              label={`Open ${interview.company} interview email in Gmail`}
              compact
            />

            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
            >
              <a
                href={buildGoogleCalendarUrl(interview)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
              >
                <CalendarPlus className="mr-1.5 size-4" aria-hidden="true" />
                Add to Google Calendar
              </a>
            </Button>

            {isUpcoming ? (
              <Button
                type="button"
                size="sm"
                className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                disabled={completeMutation.isPending}
                onClick={(e) => {
                  e.stopPropagation();
                  completeMutation.mutate(interview.id);
                }}
              >
                <Check className="mr-1.5 size-4" aria-hidden="true" />
                Mark completed
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-white/60">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#A4F4FD]">
              <Clock className="size-4 text-[#00d2ff]" aria-hidden="true" />
              {formatDateTime(interview.scheduledAt)} ({interview.durationMinutes} min)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Video className="size-4" aria-hidden="true" />
              {interview.format} · {interview.locationOrPlatform}
            </span>
            {interview.interviewer ? (
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="size-4" aria-hidden="true" />
                {interview.interviewer}
              </span>
            ) : null}
          </div>

          {interview.notes ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5 text-sm text-white/70">
              {interview.notes}
            </p>
          ) : null}

          <div
            className="flex flex-wrap items-center gap-4 pt-1 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {interview.meetingLink ? (
              <a
                href={interview.meetingLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 font-medium text-[#00d2ff] hover:underline"
              >
                Join meeting link
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            ) : null}
            <Link
              to={`/applications/${interview.applicationId}`}
              onClick={(e) => e.stopPropagation()}
              className="font-medium text-[#A4F4FD] hover:underline"
            >
              View application details
            </Link>
          </div>
        </div>
      </LiquidGlassCard>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interviews"
        description="Track upcoming and past rounds, receive 24h/1h reminders, and export to Google Calendar."
        actions={
          <Button
            type="button"
            onClick={handleOpenSchedule}
            disabled={applications.length === 0}
            className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
          >
            <Plus className="mr-1.5 size-4" aria-hidden="true" />
            Schedule Interview
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState variant="cards" rows={4} label="Loading interviews..." />
      ) : isError || !data ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Could not load interviews."}
          onRetry={() => void refetch()}
        />
      ) : (
        <Tabs defaultValue="upcoming" className="space-y-4">
          <TabsList className="h-auto w-fit max-w-full flex-wrap justify-start gap-1 border border-white/10 bg-white/[0.03] p-1">
            <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="upcoming">
              Upcoming ({data.upcoming.length})
            </TabsTrigger>
            <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="past">
              Past ({data.past.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="upcoming" className="space-y-4">
            {data.upcoming.length === 0 ? (
              <EmptyState
                icon={CalendarCheck}
                title="No upcoming interviews"
                description="Schedule an interview round or confirm an AI-detected invite to track it here."
                action={
                  applications.length > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleOpenSchedule}
                      className="border-white/15 bg-white/5 text-white hover:bg-white/10"
                    >
                      Schedule Interview
                    </Button>
                  ) : (
                    <Button
                      asChild
                      variant="outline"
                      className="border-white/15 bg-white/5 text-white hover:bg-white/10"
                    >
                      <Link to="/applications">Add an Application First</Link>
                    </Button>
                  )
                }
              />
            ) : (
              <div className="space-y-4">
                {data.upcoming.map((iv) => renderInterviewCard(iv, true))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="past" className="space-y-4">
            {data.past.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="No past interviews yet"
                description="Completed interviews and panel feedback notes will appear here."
              />
            ) : (
              <div className="space-y-4">
                {data.past.map((iv) => renderInterviewCard(iv, false))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="border-white/10 bg-[#121316] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Schedule interview</DialogTitle>
            <DialogDescription className="text-white/60">
              Add an upcoming round and enable 24h &amp; 1h reminders plus Google Calendar export.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateInterview} className="space-y-4">
            {formError ? (
              <p className="text-xs font-medium text-rose-400">{formError}</p>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="iv-app">Application *</Label>
              <Select value={applicationId} onValueChange={setApplicationId}>
                <SelectTrigger id="iv-app" className="border-white/10 bg-white/[0.03] text-white">
                  <SelectValue placeholder="Choose application" />
                </SelectTrigger>
                <SelectContent className="border-white/10 bg-[#14161b] text-white">
                  {applications.map((app) => (
                    <SelectItem key={app.id} value={app.id}>
                      {app.company} — {app.role}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="iv-round">Round *</Label>
                <Input
                  id="iv-round"
                  value={round}
                  onChange={(e) => setRound(e.target.value)}
                  className="border-white/10 bg-white/[0.03] text-white"
                  placeholder="Technical Screen"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="iv-when">Date &amp; time *</Label>
                <Input
                  id="iv-when"
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="border-white/10 bg-white/[0.03] text-white"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="iv-format">Format</Label>
                <Select
                  value={format}
                  onValueChange={(v) =>
                    setFormat(v as "Video Call" | "Phone Screen" | "On-site")
                  }
                >
                  <SelectTrigger
                    id="iv-format"
                    className="border-white/10 bg-white/[0.03] text-white"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-white/10 bg-[#14161b] text-white">
                    <SelectItem value="Video Call">Video Call</SelectItem>
                    <SelectItem value="Phone Screen">Phone Screen</SelectItem>
                    <SelectItem value="On-site">On-site</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="iv-platform">Platform / Location</Label>
                <Input
                  id="iv-platform"
                  value={locationOrPlatform}
                  onChange={(e) => setLocationOrPlatform(e.target.value)}
                  className="border-white/10 bg-white/[0.03] text-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="iv-duration">Minutes</Label>
                <Input
                  id="iv-duration"
                  type="number"
                  min={15}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value) || 45)}
                  className="border-white/10 bg-white/[0.03] text-white"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="iv-link">Meeting link</Label>
                <Input
                  id="iv-link"
                  type="url"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="border-white/10 bg-white/[0.03] text-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="iv-interviewer">Interviewer</Label>
                <Input
                  id="iv-interviewer"
                  value={interviewer}
                  onChange={(e) => setInterviewer(e.target.value)}
                  placeholder="Optional"
                  className="border-white/10 bg-white/[0.03] text-white"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="iv-notes">Prep notes</Label>
              <Textarea
                id="iv-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="border-white/10 bg-white/[0.03] text-white"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={createMutation.isPending}
                className="border-white/15 bg-white/5 text-white hover:bg-white/10"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createMutation.isPending}
                className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
              >
                {createMutation.isPending ? "Saving..." : "Schedule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
