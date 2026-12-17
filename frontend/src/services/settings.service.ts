import type { GmailConnection, ProfileUpdateInput, User } from "@/types";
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

export async function getGmailAuthUrl(): Promise<{ authUrl: string; configured: boolean }> {
  return apiRequest<{ authUrl: string; configured: boolean }>("/integrations/gmail/auth-url");
}

export async function disconnectGmail(): Promise<GmailConnection> {
  return apiRequest<GmailConnection>("/integrations/gmail", {
    method: "DELETE",
  });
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
  return apiRequest("/integrations/gmail/sync", {
    method: "POST",
  });
}

export async function toggleGmailAutoScan(enabled: boolean): Promise<GmailConnection> {
  return apiRequest<GmailConnection>("/integrations/gmail/preferences", {
    method: "PATCH",
    body: { autoScanEnabled: enabled },
  });
}
