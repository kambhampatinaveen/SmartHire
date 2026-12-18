import { useState } from "react";
import {
  Bell,
  CalendarClock,
  CalendarPlus,
  CheckCheck,
  Clock,
  MailCheck,
  Radio,
  Sparkles,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import {
  useMarkAllNotificationsRead,
  useNotifications,
  useNotificationsWebSocket,
  useToggleNotificationRead,
  useUnreadNotificationCount,
} from "@/hooks/use-notifications";
import { useConnectedGmailEmail } from "@/hooks/use-settings";
import { formatRelativeTime } from "@/lib/format";
import { buildGmailMessageUrl, openGmailUrl } from "@/lib/gmail";
import { cn } from "@/lib/utils";
import { getInterviewCalendarUrl } from "@/services/interviews.service";
import type { NotificationItem } from "@/types";

const CATEGORY_META: Record<
  NotificationItem["category"],
  { label: string; icon: typeof Bell }
> = {
  ai_update: { label: "AI Update", icon: Sparkles },
  interview: { label: "Interview", icon: CalendarClock },
  reminder: { label: "Reminder", icon: Clock },
  system: { label: "System", icon: MailCheck },
};

export function NotificationsPage() {
  const [filter, setFilter] = useState<"all" | "unread" | "read">("all");
  const { isAuthenticated } = useAuth();
  const { data: notifications = [], isLoading, isError, error, refetch } = useNotifications(filter);
  const { data: unreadCount = 0 } = useUnreadNotificationCount();
  const { connected: wsConnected } = useNotificationsWebSocket(isAuthenticated);
  const toggleMutation = useToggleNotificationRead();
  const markAllMutation = useMarkAllNotificationsRead();
  const connectedGmailEmail = useConnectedGmailEmail();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Real-time interview reminders and AI-detected email alerts."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Badge
              variant="outline"
              className="gap-1.5 border-white/15 bg-white/[0.03] text-white/80"
            >
              <Radio
                className={cn(
                  "size-3",
                  wsConnected ? "text-[#00d2ff]" : "text-white/40",
                )}
                aria-hidden="true"
              />
              {wsConnected ? "Live WebSocket connected" : "Connecting..."}
            </Badge>
            <Button
              type="button"
              size="sm"
              className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
              onClick={() => markAllMutation.mutate()}
              disabled={unreadCount === 0 || markAllMutation.isPending}
            >
              <CheckCheck className="mr-1.5 size-4" aria-hidden="true" />
              Mark all read
            </Button>
          </div>
        }
      />

      <Tabs
        value={filter}
        onValueChange={(v) => setFilter(v as "all" | "unread" | "read")}
      >
        <TabsList className="h-auto w-fit max-w-full flex-wrap justify-start gap-1 border border-white/10 bg-white/[0.03] p-1">
          <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="all">
            All
          </TabsTrigger>
          <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="unread">
            Unread ({unreadCount})
          </TabsTrigger>
          <TabsTrigger className="flex-none px-3 py-1.5 text-xs sm:text-sm" value="read">
            Read
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <LoadingState variant="table" rows={5} label="Loading notifications..." />
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Could not load notifications."}
          onRetry={() => void refetch()}
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === "unread" ? "You're all caught up" : "No notifications found"}
          description={
            filter === "unread"
              ? "Every interview reminder and AI update has been read."
              : "New alerts from email scans and upcoming interview reminders will appear here automatically."
          }
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => {
            const meta = CATEGORY_META[item.category];
            const Icon = meta.icon;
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
                  "p-4 transition-colors",
                  !item.read && "bg-[#3D81E3]/[0.08]",
                  gmailUrl && "cursor-pointer hover:border-[#3D81E3]/45",
                )}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10",
                        item.read
                          ? "bg-white/[0.03] text-white/50"
                          : "bg-[#3D81E3]/20 text-[#A4F4FD]",
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.read ? (
                          <span
                            className="size-2 rounded-full bg-[#00d2ff]"
                            aria-label="Unread notification"
                          />
                        ) : null}
                        <p className="text-sm font-semibold text-white">{item.title}</p>
                        <Badge
                          variant="outline"
                          className="border-white/15 bg-white/5 text-[11px] text-white/75"
                        >
                          {meta.label}
                        </Badge>
                        <span className="text-xs text-white/50">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-white/60">{item.message}</p>
                      {item.linkTo ? (
                        <div
                          className="flex flex-wrap items-center gap-4 pt-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            to={item.linkTo.split("?")[0] || item.linkTo}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-block text-xs font-medium text-[#A4F4FD] hover:underline"
                          >
                            Open related page →
                          </Link>
                          {item.linkTo.startsWith("/interviews?calendar=") ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const interviewId = item.linkTo?.split("calendar=")[1];
                                if (!interviewId) return;
                                void getInterviewCalendarUrl(interviewId).then((url) => {
                                  window.open(url, "_blank", "noopener,noreferrer");
                                });
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#00d2ff] hover:underline"
                            >
                              <CalendarPlus className="size-3.5" aria-hidden="true" />
                              Add to Google Calendar
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div
                    className="flex shrink-0 flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <OpenInGmailButton
                      rfc822MessageId={item.rfc822MessageId}
                      threadId={item.gmailThreadId}
                      threadVerified={item.gmailThreadVerified}
                      connectedEmail={connectedGmailEmail}
                      label={`Open email for ${item.title} in Gmail`}
                      compact
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-[44px] shrink-0 border-white/15 bg-white/[0.03] text-white hover:bg-white/10 sm:min-h-0"
                      disabled={toggleMutation.isPending}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMutation.mutate({ id: item.id, read: !item.read });
                      }}
                    >
                      {item.read ? "Mark unread" : "Mark read"}
                    </Button>
                  </div>
                </div>
              </LiquidGlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
