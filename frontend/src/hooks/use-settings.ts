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
  });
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
    mutationFn: () => settingsService.getGmailAuthUrl(),
    onSuccess: ({ authUrl }) => {
      window.location.assign(authUrl);
    },
  });
}

export function useDisconnectGmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => settingsService.disconnectGmail(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEYS.all });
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
