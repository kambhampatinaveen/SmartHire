import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Trash2,
  Unplug,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ErrorState } from "@/components/common/ErrorState";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  useConnectGmail,
  useDeleteMyData,
  useDisconnectGmail,
  useRecordGmailConsent,
  useRescanGmail,
  useSettings,
  useSyncGmailNow,
  useToggleGmailAutoScan,
  useUpdateProfile,
} from "@/hooks/use-settings";
import { formatDateTime } from "@/lib/format";
import { settingsProfileSchema, type SettingsProfileFormValues } from "@/schemas/settings";

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, isLoading, isError, error, refetch } = useSettings();

  const updateProfileMutation = useUpdateProfile();
  const connectGmailMutation = useConnectGmail();
  const disconnectGmailMutation = useDisconnectGmail();
  const syncGmailMutation = useSyncGmailNow();
  const toggleAutoScanMutation = useToggleGmailAutoScan();
  const recordConsentMutation = useRecordGmailConsent();
  const rescanGmailMutation = useRescanGmail();
  const deleteMyDataMutation = useDeleteMyData();

  const [profileSaved, setProfileSaved] = useState(false);
  const [gmailConnectedBanner, setGmailConnectedBanner] = useState(false);
  const [gmailErrorBanner, setGmailErrorBanner] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnectMode, setDisconnectMode] = useState<"keep" | "delete">("keep");
  const [disconnectDeleteConfirmed, setDisconnectDeleteConfirmed] = useState(false);
  const [deleteDataOpen, setDeleteDataOpen] = useState(false);
  const [dataDeletedMessage, setDataDeletedMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<SettingsProfileFormValues>({
    resolver: zodResolver(settingsProfileSchema),
    defaultValues: {
      fullName: "",
      email: "",
      universityOrTitle: "",
      targetRole: "",
      location: "",
    },
  });

  useEffect(() => {
    const gmailError = searchParams.get("gmail_error");
    if (searchParams.get("gmail") === "connected") {
      setGmailConnectedBanner(true);
      setGmailErrorBanner(null);
      searchParams.delete("gmail");
      setSearchParams(searchParams, { replace: true });
      void refetch();
    } else if (gmailError) {
      setGmailErrorBanner(
        gmailError === "cancelled"
          ? "Gmail permission was cancelled. Your inbox remains disconnected."
          : "Could not connect Gmail. Please verify OAuth configuration and try again.",
      );
      searchParams.delete("gmail_error");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, refetch]);

  useEffect(() => {
    if (data?.profile) {
      reset({
        fullName: data.profile.fullName,
        email: data.profile.email,
        universityOrTitle: data.profile.universityOrTitle,
        targetRole: data.profile.targetRole,
        location: data.profile.location,
      });
    }
  }, [data, reset]);

  const onSaveProfile = async (values: SettingsProfileFormValues) => {
    await updateProfileMutation.mutateAsync(values);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2200);
  };

  const gmailError =
    connectGmailMutation.error ||
    syncGmailMutation.error ||
    disconnectGmailMutation.error ||
    rescanGmailMutation.error ||
    recordConsentMutation.error ||
    deleteMyDataMutation.error;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your profile and read-only Gmail inbox connection."
      />

      {gmailConnectedBanner ? (
        <Alert className="border-emerald-400/35 bg-emerald-500/10 text-emerald-200">
          <CheckCircle2 className="size-4 text-emerald-300" aria-hidden="true" />
          <AlertDescription>
            Gmail connected with read-only access. Background scanning will check for new recruitment emails every 5 minutes.
          </AlertDescription>
        </Alert>
      ) : null}

      {gmailErrorBanner ? (
        <Alert variant="destructive" className="border-rose-400/35 bg-rose-500/10 text-rose-200">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>{gmailErrorBanner}</AlertDescription>
        </Alert>
      ) : null}

      {dataDeletedMessage ? (
        <Alert className="border-emerald-400/35 bg-emerald-500/10 text-emerald-200">
          <CheckCircle2 className="size-4 text-emerald-300" aria-hidden="true" />
          <AlertDescription>{dataDeletedMessage}</AlertDescription>
        </Alert>
      ) : null}

      {isLoading ? (
        <LoadingState variant="detail" label="Loading settings..." />
      ) : isError || !data ? (
        <ErrorState
          message={error instanceof Error ? error.message : "Could not load settings."}
          onRetry={() => void refetch()}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <LiquidGlassCard className="p-6 lg:col-span-7">
            <h2 className="text-base font-semibold text-white">Profile</h2>
            <p className="mt-1 text-xs text-white/60">
              Personal details used across your workspace and recruitment profile.
            </p>

            <form
              onSubmit={handleSubmit(onSaveProfile)}
              className="mt-5 space-y-4"
              noValidate
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="set-name" className="text-white/85">
                    Full name
                  </Label>
                  <Input
                    id="set-name"
                    className="border-white/10 bg-white/[0.03] text-white"
                    {...register("fullName")}
                  />
                  {errors.fullName ? (
                    <p className="text-xs font-medium text-rose-400">
                      {errors.fullName.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-email" className="text-white/85">
                    Email
                  </Label>
                  <Input
                    id="set-email"
                    type="email"
                    className="border-white/10 bg-white/[0.03] text-white"
                    {...register("email")}
                  />
                  {errors.email ? (
                    <p className="text-xs font-medium text-rose-400">
                      {errors.email.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="set-title" className="text-white/85">
                    University / Current Title
                  </Label>
                  <Input
                    id="set-title"
                    className="border-white/10 bg-white/[0.03] text-white"
                    {...register("universityOrTitle")}
                  />
                  {errors.universityOrTitle ? (
                    <p className="text-xs font-medium text-rose-400">
                      {errors.universityOrTitle.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-location" className="text-white/85">
                    Location
                  </Label>
                  <Input
                    id="set-location"
                    className="border-white/10 bg-white/[0.03] text-white"
                    {...register("location")}
                  />
                  {errors.location ? (
                    <p className="text-xs font-medium text-rose-400">
                      {errors.location.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-role" className="text-white/85">
                  Target role
                </Label>
                <Input
                  id="set-role"
                  className="border-white/10 bg-white/[0.03] text-white"
                  {...register("targetRole")}
                />
                {errors.targetRole ? (
                  <p className="text-xs font-medium text-rose-400">
                    {errors.targetRole.message}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-emerald-300">
                  {profileSaved ? (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Check className="size-3.5" aria-hidden="true" />
                      Profile updated
                    </span>
                  ) : null}
                </span>
                <Button
                  type="submit"
                  className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                  disabled={updateProfileMutation.isPending || !isDirty}
                >
                  {updateProfileMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                      Saving...
                    </>
                  ) : (
                    "Save profile"
                  )}
                </Button>
              </div>
            </form>
          </LiquidGlassCard>

          <LiquidGlassCard className="p-6 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">Gmail Integration</h2>
              <Badge
                variant="outline"
                className={
                  data.gmail.connectionStatus === "needs_reconnect"
                    ? "border-rose-400/35 bg-rose-500/15 text-rose-200"
                    : data.gmail.connected
                      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                      : "border-white/15 bg-white/5 text-white/70"
                }
              >
                {data.gmail.connectionStatus === "needs_reconnect"
                  ? "Needs Reconnect"
                  : data.gmail.connected
                    ? "Connected"
                    : "Not connected"}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-white/60">
              Separate read-only Google OAuth (`gmail.readonly`) with encrypted token storage.
            </p>

            <div className="mt-5 space-y-4">
              {gmailError ? (
                <Alert
                  variant="destructive"
                  role="alert"
                  className="border-rose-500/35 bg-rose-500/10 text-rose-200"
                >
                  <AlertCircle className="size-4" aria-hidden="true" />
                  <AlertDescription>
                    {gmailError instanceof Error ? gmailError.message : "Gmail operation failed."}
                  </AlertDescription>
                </Alert>
              ) : null}

              {data.gmail.connected ? (
                <>
                  {data.gmail.connectionStatus === "needs_reconnect" ? (
                    <Alert
                      variant="destructive"
                      className="border-rose-400/35 bg-rose-500/10 text-rose-200"
                    >
                      <AlertCircle className="size-4" aria-hidden="true" />
                      <AlertDescription className="space-y-2">
                        <p>
                          Google access expired or was revoked. Reconnect Gmail to continue scanning.
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          className="bg-rose-500 text-white hover:bg-rose-500/90"
                          disabled={connectGmailMutation.isPending}
                          onClick={() => connectGmailMutation.mutate(true)}
                        >
                          Reconnect Gmail
                        </Button>
                      </AlertDescription>
                    </Alert>
                  ) : null}

                  <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
                    <CheckCircle2
                      className={`mt-0.5 size-5 shrink-0 ${
                        data.gmail.connectionStatus === "needs_reconnect"
                          ? "text-rose-300"
                          : "text-emerald-300"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">
                        {data.gmail.email}
                      </p>
                      <p className="text-xs text-white/60">
                        Last synced:{" "}
                        {data.gmail.lastSyncedAt
                          ? formatDateTime(data.gmail.lastSyncedAt)
                          : "Never"}
                      </p>
                    </div>
                  </div>

                  {!data.gmail.privacyConsentedAt ? (
                    <div className="space-y-3 rounded-xl border border-[#3D81E3]/35 bg-[#3D81E3]/10 p-3.5">
                      <p className="text-xs text-white/85">
                        <strong>Privacy Notice:</strong> Gmail access is strictly read-only. Scrubbed job-related email text (with OTPs, passwords, and payment cards removed) is sent to Groq AI solely for status and job opening classification.
                      </p>
                      <label className="flex items-start gap-2 text-xs text-white/80">
                        <input
                          type="checkbox"
                          checked={consentChecked}
                          onChange={(e) => setConsentChecked(e.target.checked)}
                          className="mt-0.5 size-4 rounded border-white/25 bg-black/40 accent-[#3D81E3]"
                        />
                        <span>
                          I understand and consent to read-only scanning and Groq AI classification before starting the first inbox scan.
                        </span>
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        className="w-full bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                        disabled={!consentChecked || recordConsentMutation.isPending}
                        onClick={() => recordConsentMutation.mutate()}
                      >
                        {recordConsentMutation.isPending
                          ? "Starting Backfill..."
                          : "Confirm Consent & Start Scan"}
                      </Button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-white/80">Inbox Backfill</span>
                        <span className="capitalize text-[#A4F4FD]">
                          {data.gmail.backfillStatus === "paused_rate_limit"
                            ? "Paused (rate limit)"
                            : (data.gmail.backfillStatus ?? "not_started").replace("_", " ")}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#3D81E3] to-[#00d2ff] transition-all"
                          style={{
                            width: `${
                              data.gmail.backfillStatus === "completed"
                                ? 100
                                : (data.gmail.backfillTotalEstimate ?? 0) > 0
                                  ? Math.min(
                                      100,
                                      Math.round(
                                        ((data.gmail.backfillScannedCount ?? 0) /
                                          (data.gmail.backfillTotalEstimate ?? 1)) *
                                          100,
                                      ),
                                    )
                                  : 0
                            }%`,
                          }}
                        />
                      </div>
                      <p className="text-[11px] text-white/60">
                        Scanned: {data.gmail.backfillScannedCount ?? 0} · Found:{" "}
                        {data.gmail.backfillFoundCount ?? 0}
                        {data.gmail.backfillStatus === "running" &&
                        (data.gmail.backfillTotalEstimate ?? 0) >
                          (data.gmail.backfillScannedCount ?? 0)
                          ? ` · Remaining: ${
                              (data.gmail.backfillTotalEstimate ?? 0) -
                              (data.gmail.backfillScannedCount ?? 0)
                            }`
                          : ""}
                      </p>
                      {data.gmail.backfillStatus === "paused_rate_limit" ? (
                        <div className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-2 text-[11px] text-sky-100">
                          Scan paused: waiting for AI rate limit to reset, resuming automatically{" "}
                          {data.gmail.rateLimitResetAt
                            ? `at ${new Date(data.gmail.rateLimitResetAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}`
                            : "shortly"}
                          .
                        </div>
                      ) : data.gmail.backfillStatus === "failed" ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-100">
                          <span className="truncate">
                            {data.gmail.lastError ||
                              data.gmail.lastErrorCode ||
                              "Scan failed or stalled."}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 shrink-0 border-amber-300/40 bg-amber-500/15 px-2 text-[11px] text-amber-100 hover:bg-amber-500/25"
                            disabled={
                              rescanGmailMutation.isPending ||
                              !data.gmail.privacyConsentedAt ||
                              data.gmail.connectionStatus === "needs_reconnect"
                            }
                            onClick={() => rescanGmailMutation.mutate()}
                          >
                            Retry
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <Label htmlFor="gmail-auto-scan" className="text-sm font-medium text-white">
                        Auto-scan every 5 minutes
                      </Label>
                      <p className="text-xs text-white/60">
                        Route low-confidence AI classifications to Email Review.
                      </p>
                    </div>
                    <Switch
                      id="gmail-auto-scan"
                      checked={data.gmail.autoScanEnabled}
                      disabled={
                        toggleAutoScanMutation.isPending ||
                        data.gmail.connectionStatus === "needs_reconnect"
                      }
                      onCheckedChange={(checked) => toggleAutoScanMutation.mutate(checked)}
                    />
                  </div>

                  <Separator className="bg-white/10" />

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-[44px] border-white/15 bg-white/[0.03] text-white hover:bg-white/10 sm:min-h-0"
                      disabled={
                        syncGmailMutation.isPending ||
                        data.gmail.connectionStatus === "needs_reconnect"
                      }
                      onClick={() => syncGmailMutation.mutate()}
                    >
                      <RefreshCw
                        className={`mr-1.5 size-3.5 ${
                          syncGmailMutation.isPending ? "animate-spin" : ""
                        }`}
                        aria-hidden="true"
                      />
                      {syncGmailMutation.isPending ? "Syncing..." : "Sync Now"}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-[44px] border-white/15 bg-white/[0.03] text-white hover:bg-white/10 sm:min-h-0"
                      disabled={
                        rescanGmailMutation.isPending ||
                        !data.gmail.privacyConsentedAt ||
                        data.gmail.connectionStatus === "needs_reconnect"
                      }
                      onClick={() => rescanGmailMutation.mutate()}
                    >
                      <RotateCw
                        className={`mr-1.5 size-3.5 ${
                          rescanGmailMutation.isPending ? "animate-spin" : ""
                        }`}
                        aria-hidden="true"
                      />
                      {rescanGmailMutation.isPending ? "Starting..." : "Rescan"}
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-[44px] text-white/70 hover:bg-white/10 hover:text-white sm:min-h-0"
                      disabled={disconnectGmailMutation.isPending}
                      onClick={() => {
                        setDisconnectMode("keep");
                        setDisconnectDeleteConfirmed(false);
                        setDisconnectOpen(true);
                      }}
                    >
                      <Unplug className="mr-1.5 size-3.5" aria-hidden="true" />
                      Disconnect
                    </Button>
                  </div>

                  <div className="pt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-[44px] w-full justify-start text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 sm:min-h-0"
                      onClick={() => setDeleteDataOpen(true)}
                    >
                      <Trash2 className="mr-1.5 size-3.5" aria-hidden="true" />
                      Delete my data &amp; disconnect Gmail
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-white/70">
                    <ShieldCheck
                      className="mt-0.5 size-4 shrink-0 text-[#00d2ff]"
                      aria-hidden="true"
                    />
                    <span>
                      <strong>Privacy Notice:</strong> SmartHire requests strictly read-only Gmail access (`gmail.readonly`). Scrubbed job-related email text (with OTPs, passwords, and payment card numbers removed) is sent to Groq AI solely to detect job applications and job openings.
                    </span>
                  </div>

                  {data.gmail.previousEmail ? (
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-white/75">
                      Previously synced: <strong className="text-white">{data.gmail.previousEmail}</strong>
                      {data.gmail.lastSyncedAt
                        ? ` · Last sync ${formatDateTime(data.gmail.lastSyncedAt)}`
                        : ""}
                      . Reconnecting this Gmail resumes from your saved cursor without rescanning old messages.
                    </div>
                  ) : null}

                  <label className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-white/80 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="mt-0.5 size-4 rounded border-white/25 bg-black/40 accent-[#3D81E3]"
                    />
                    <span>
                      I understand that Gmail access is read-only and consent to sending scrubbed recruitment email text to Groq for classification before the first scan runs.
                    </span>
                  </label>

                  <Button
                    type="button"
                    className="w-full bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                    disabled={!consentChecked || connectGmailMutation.isPending}
                    onClick={() => connectGmailMutation.mutate(consentChecked)}
                  >
                    <Mail className="mr-2 size-4" aria-hidden="true" />
                    {connectGmailMutation.isPending
                      ? "Redirecting to Google..."
                      : "Connect Gmail"}
                  </Button>
                </div>
              )}
            </div>
          </LiquidGlassCard>

          <LiquidGlassCard className="p-6 lg:col-span-12">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">Sync status</h2>
                <p className="mt-1 text-xs text-white/60">
                  Live diagnostics for your read-only Gmail connection, scopes, backfill progress, and latest sync errors.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                disabled={
                  !data.gmail.connected ||
                  !data.gmail.privacyConsentedAt ||
                  data.gmail.connectionStatus === "needs_reconnect" ||
                  rescanGmailMutation.isPending
                }
                onClick={() => rescanGmailMutation.mutate()}
              >
                <RotateCw
                  className={`mr-1.5 size-3.5 ${
                    rescanGmailMutation.isPending ? "animate-spin" : ""
                  }`}
                  aria-hidden="true"
                />
                {rescanGmailMutation.isPending ? "Starting backfill..." : "Run backfill now"}
              </Button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[11px] uppercase tracking-wider text-white/50">Connection</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {data.gmail.connectionStatus === "needs_reconnect"
                    ? "Needs Reconnect"
                    : data.gmail.connected
                      ? "Connected"
                      : "Not connected"}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[11px] uppercase tracking-wider text-white/50">Granted Scopes</p>
                <p
                  className="mt-1 truncate text-xs font-medium text-[#A4F4FD]"
                  title={data.gmail.scopes ?? "None"}
                >
                  {data.gmail.scopes
                    ? data.gmail.scopes.replace("https://www.googleapis.com/auth/", "")
                    : "None"}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[11px] uppercase tracking-wider text-white/50">Last Sync</p>
                <p className="mt-1 text-xs font-medium text-white">
                  {data.gmail.lastSyncedAt ? formatDateTime(data.gmail.lastSyncedAt) : "Never"}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[11px] uppercase tracking-wider text-white/50">
                  Backfill Status
                </p>
                <p className="mt-1 text-xs font-medium capitalize text-white">
                  {data.gmail.backfillStatus === "paused_rate_limit"
                    ? "Paused (rate limit)"
                    : (data.gmail.backfillStatus ?? "not_started").replace("_", " ")}
                </p>
                <p className="mt-0.5 text-[11px] text-white/65">
                  {data.gmail.backfillScannedCount ?? 0} scanned /{" "}
                  {data.gmail.backfillFoundCount ?? 0} found
                  {data.gmail.backfillStatus === "running" &&
                  (data.gmail.backfillTotalEstimate ?? 0) >
                    (data.gmail.backfillScannedCount ?? 0)
                    ? ` / ${
                        (data.gmail.backfillTotalEstimate ?? 0) -
                        (data.gmail.backfillScannedCount ?? 0)
                      } remaining`
                    : ""}
                </p>
                {data.gmail.backfillCompletedAt ? (
                  <p className="mt-0.5 text-[10px] text-white/50">
                    Completed: {formatDateTime(data.gmail.backfillCompletedAt)}
                  </p>
                ) : data.gmail.backfillLastHeartbeat ? (
                  <p className="mt-0.5 text-[10px] text-white/50">
                    Heartbeat: {formatDateTime(data.gmail.backfillLastHeartbeat)}
                  </p>
                ) : data.gmail.backfillStartedAt ? (
                  <p className="mt-0.5 text-[10px] text-white/50">
                    Started: {formatDateTime(data.gmail.backfillStartedAt)}
                  </p>
                ) : null}
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[11px] uppercase tracking-wider text-white/50">Last Error</p>
                <p
                  className={`mt-1 truncate text-xs font-medium ${
                    data.gmail.backfillStatus === "paused_rate_limit"
                      ? "text-[#A4F4FD]"
                      : data.gmail.lastError || data.gmail.lastErrorCode
                        ? "text-rose-300"
                        : "text-emerald-300"
                  }`}
                  title={
                    data.gmail.backfillStatus === "paused_rate_limit"
                      ? "Waiting for rate limit reset"
                      : data.gmail.lastError || data.gmail.lastErrorCode || "None"
                  }
                >
                  {data.gmail.backfillStatus === "paused_rate_limit"
                    ? "Paused (rate limit reset scheduled)"
                    : data.gmail.lastError || data.gmail.lastErrorCode || "None"}
                </p>
              </div>
            </div>
          </LiquidGlassCard>
        </div>
      )}

      <Dialog open={disconnectOpen} onOpenChange={setDisconnectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disconnect Gmail</DialogTitle>
            <DialogDescription>
              Choose whether to keep your synced applications, Job Openings, and scan progress, or delete all synced Gmail data.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-white/10 bg-white/[0.02] p-3 text-xs">
              <input
                type="radio"
                name="disconnect-mode"
                checked={disconnectMode === "keep"}
                onChange={() => {
                  setDisconnectMode("keep");
                  setDisconnectDeleteConfirmed(false);
                }}
                className="mt-0.5 accent-[#3D81E3]"
              />
              <div>
                <p className="font-semibold text-white">Disconnect and keep my data (Recommended)</p>
                <p className="mt-0.5 text-white/60">
                  Revokes Google access and deletes stored tokens only. All applications, Job Openings, notifications, and sync cursor stay saved so reconnecting resumes where you left off.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-rose-500/25 bg-rose-500/5 p-3 text-xs">
              <input
                type="radio"
                name="disconnect-mode"
                checked={disconnectMode === "delete"}
                onChange={() => setDisconnectMode("delete")}
                className="mt-0.5 accent-rose-500"
              />
              <div>
                <p className="font-semibold text-rose-200">Disconnect and delete all my data</p>
                <p className="mt-0.5 text-rose-200/70">
                  Revokes Google access, deletes tokens, and permanently wipes synced email records, AI detections, Job Openings, notifications, and Gmail-created applications.
                </p>
              </div>
            </label>

            {disconnectMode === "delete" ? (
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-xs text-rose-100">
                <input
                  type="checkbox"
                  checked={disconnectDeleteConfirmed}
                  onChange={(e) => setDisconnectDeleteConfirmed(e.target.checked)}
                  className="mt-0.5 accent-rose-500"
                />
                <span>
                  I confirm I want to permanently delete all synced Gmail data.
                </span>
              </label>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDisconnectOpen(false)}
              disabled={disconnectGmailMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={disconnectMode === "delete" ? "destructive" : "default"}
              disabled={
                disconnectGmailMutation.isPending ||
                (disconnectMode === "delete" && !disconnectDeleteConfirmed)
              }
              onClick={() => {
                const purge = disconnectMode === "delete";
                void disconnectGmailMutation.mutateAsync(purge).then(() => {
                  setDisconnectOpen(false);
                  if (purge) {
                    setDataDeletedMessage(
                      "Disconnected Gmail and permanently deleted all synced Gmail data.",
                    );
                  }
                });
              }}
            >
              {disconnectGmailMutation.isPending
                ? "Disconnecting..."
                : disconnectMode === "delete"
                  ? "Disconnect & Delete Data"
                  : "Disconnect & Keep Data"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteDataOpen}
        onOpenChange={setDeleteDataOpen}
        title="Delete synced Gmail data?"
        description="This disconnects your Gmail account, deletes encrypted OAuth tokens, and permanently removes synced email records, AI detections, detected Job Openings, notifications, and Gmail-created applications. Manually added applications remain intact."
        confirmLabel="Delete my data & disconnect"
        destructive
        isLoading={deleteMyDataMutation.isPending}
        onConfirm={() => {
          void deleteMyDataMutation.mutateAsync().then((res) => {
            setDeleteDataOpen(false);
            setDataDeletedMessage(
              `Disconnected Gmail and deleted ${res.deletedProcessedEmails} emails, ${res.deletedDetections} detections, ${res.deletedJobOpenings} job openings, and ${res.deletedGmailApplications} Gmail applications.`,
            );
          });
        }}
      />
    </div>
  );
}
