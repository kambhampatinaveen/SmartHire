import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as emailReviewService from "@/services/email-review.service";
import * as settingsService from "@/services/settings.service";
import type { ApplicationStatus } from "@/types";

export const EMAIL_REVIEW_KEYS = {
  all: ["email-reviews"] as const,
};

export function useEmailDetections() {
  return useQuery({
    queryKey: EMAIL_REVIEW_KEYS.all,
    queryFn: () => emailReviewService.getEmailDetections(),
  });
}

export function useConfirmEmailDetection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => emailReviewService.confirmEmailDetection(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: EMAIL_REVIEW_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["interviews"] });
    },
  });
}

export function useEditEmailDetection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      updates,
    }: {
      id: string;
      updates: {
        company: string;
        role: string;
        detectedStatus: ApplicationStatus;
        extractedInterviewAt?: string;
        aiSummary: string;
      };
    }) => emailReviewService.editEmailDetection(id, updates),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: EMAIL_REVIEW_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["interviews"] });
    },
  });
}

export function useRejectEmailDetection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => emailReviewService.rejectEmailDetection(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: EMAIL_REVIEW_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useSyncInbox() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => settingsService.syncGmailNow(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: EMAIL_REVIEW_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
  });
}
