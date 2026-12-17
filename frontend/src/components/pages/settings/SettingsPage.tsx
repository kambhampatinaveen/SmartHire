import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router-dom";
import { ErrorState } from "@/components/common/ErrorState";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { LoadingState } from "@/components/common/LoadingState";
import { PageHeader } from "@/components/common/PageHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  useConnectGmail,
  useDisconnectGmail,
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

  const [profileSaved, setProfileSaved] = useState(false);
  const [gmailConnectedBanner, setGmailConnectedBanner] = useState(false);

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
    if (searchParams.get("gmail") === "connected") {
      setGmailConnectedBanner(true);
      searchParams.delete("gmail");
      setSearchParams(searchParams, { replace: true });
      void refetch();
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
    connectGmailMutation.error || syncGmailMutation.error || disconnectGmailMutation.error;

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
                  data.gmail.connected
                    ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                    : "border-white/15 bg-white/5 text-white/70"
                }
              >
                {data.gmail.connected ? "Connected" : "Not connected"}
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
                  <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
                    <CheckCircle2
                      className="mt-0.5 size-5 shrink-0 text-emerald-300"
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
                      disabled={toggleAutoScanMutation.isPending}
                      onCheckedChange={(checked) => toggleAutoScanMutation.mutate(checked)}
                    />
                  </div>

                  <Separator className="bg-white/10" />

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="border-white/15 bg-white/[0.03] text-white hover:bg-white/10"
                      disabled={syncGmailMutation.isPending}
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
                      variant="ghost"
                      size="sm"
                      className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                      disabled={disconnectGmailMutation.isPending}
                      onClick={() => disconnectGmailMutation.mutate()}
                    >
                      <Unplug className="mr-1.5 size-3.5" aria-hidden="true" />
                      Disconnect
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-white/60">
                    <ShieldCheck
                      className="mt-0.5 size-4 shrink-0 text-[#00d2ff]"
                      aria-hidden="true"
                    />
                    <span>
                      SmartHire only requests read-only access to detect recruitment emails. It cannot send, edit, or delete messages.
                    </span>
                  </div>
                  <Button
                    type="button"
                    className="w-full bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                    disabled={connectGmailMutation.isPending}
                    onClick={() => connectGmailMutation.mutate()}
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
        </div>
      )}
    </div>
  );
}
