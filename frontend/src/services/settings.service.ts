import type {
  DataDeletionResult,
  GmailConnection,
  ProfileUpdateInput,
  User,
} from "@/types";
import { apiRequest } from "./api-client";

export interface SettingsData {
  profile: User;
  gmail: GmailConnection;
}

export async function getSettings(): Promise<SettingsData> {
  return apiRequest<SettingsData>("/settings");
}

export async function updateProfile(input: ProfileUpdateInput): Promise<User> {
  return apiRequest<User>("/settings/profile", {
    method: "PATCH",
    body: input,
  });
}

export async function getGmailAuthUrl(
  consent = false,
): Promise<{ authUrl: string; configured: boolean }> {
  return apiRequest<{ authUrl: string; configured: boolean }>(
    `/gmail/connect?mode=json&consent=${consent ? "true" : "false"}`,
    {
      useApiRoot: true,
    },
  );
}

export async function recordGmailConsent(): Promise<GmailConnection> {
  return apiRequest<GmailConnection>("/gmail/consent", {
    method: "POST",
    useApiRoot: true,
  });
}

export async function rescanGmail(): Promise<GmailConnection> {
  return apiRequest<GmailConnection>("/gmail/run-backfill", {
    method: "POST",
    useApiRoot: true,
  });
}

export async function deleteMySyncedData(): Promise<DataDeletionResult> {
  return apiRequest<DataDeletionResult>("/settings/my-data", {
    method: "DELETE",
  });
}

export async function getGmailStatus(): Promise<GmailConnection> {
  return apiRequest<GmailConnection>("/gmail/status", {
    useApiRoot: true,
  });
}

export async function disconnectGmail(purgeData = false): Promise<GmailConnection> {
  return apiRequest<GmailConnection>(
    `/gmail/disconnect?purge_data=${purgeData ? "true" : "false"}`,
    {
      method: "DELETE",
      useApiRoot: true,
    },
  );
}

export async function syncGmailNow(): Promise<{
  connection: GmailConnection;
  sync: {
    scanned: number;
    skipped: number;
    detectionsCreated: number;
    autoApplied: number;
  };
}> {
  return apiRequest("/gmail/sync", {
    method: "POST",
    useApiRoot: true,
  });
}

export async function toggleGmailAutoScan(enabled: boolean): Promise<GmailConnection> {
  return apiRequest<GmailConnection>("/gmail/preferences", {
    method: "PATCH",
    body: { autoScanEnabled: enabled },
    useApiRoot: true,
  });
}
