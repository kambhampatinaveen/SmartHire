import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as settingsService from "@/services/settings.service";
import type { ProfileUpdateInput } from "@/types";
import { useAuth } from "./use-auth";

export const SETTINGS_KEYS = {
  all: ["settings"] as const,
};

export function useSettings() {
  return useQuery({
    queryKey: SETTINGS_KEYS.all,
    queryFn: () => settingsService.getSettings(),
    staleTime: 60_000,
    refetchInterval: (query) => {
      const gmail = query.state.data?.gmail;
      if (gmail?.backfillStatus === "running") return 4000;
      if (gmail?.backfillStatus === "paused_rate_limit" && gmail.rateLimitResetAt) {
        const ms = new Date(gmail.rateLimitResetAt).getTime() - Date.now();
        if (ms > 0 && ms <= 5 * 60_000) return 15_000;
      }
      return false;
    },
  });
}

export function useConnectedGmailEmail(): string | null {
  const { data } = useSettings();
  return data?.gmail?.connected ? (data.gmail.email ?? null) : null;
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  return useMutation({
    mutationFn: (input: ProfileUpdateInput) => settingsService.updateProfile(input),
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEYS.all });
      await refreshUser();
    },
  });
}

export function useConnectGmail() {
  return useMutation({
    mutationFn: (consent: boolean = false) => settingsService.getGmailAuthUrl(consent),
    onSuccess: ({ authUrl }) => {
      window.location.assign(authUrl);
    },
  });
}

export function useRecordGmailConsent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => settingsService.recordGmailConsent(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useRescanGmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => settingsService.rescanGmail(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useDeleteMyData() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => settingsService.deleteMySyncedData(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["email-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["job-openings"] });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useDisconnectGmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (purgeData: boolean = false) => settingsService.disconnectGmail(purgeData),
    onSuccess: (_data, purgeData) => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      if (purgeData) {
        void queryClient.invalidateQueries({ queryKey: ["email-reviews"] });
        void queryClient.invalidateQueries({ queryKey: ["job-openings"] });
        void queryClient.invalidateQueries({ queryKey: ["applications"] });
        void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      }
    },
  });
}

export function useSyncGmailNow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => settingsService.syncGmailNow(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["email-reviews"] });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useToggleGmailAutoScan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => settingsService.toggleGmailAutoScan(enabled),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEYS.all });
    },
  });
}
