import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as interviewsService from "@/services/interviews.service";

export const INTERVIEW_KEYS = {
  all: ["interviews"] as const,
};

export function useInterviews() {
  return useQuery({
    queryKey: INTERVIEW_KEYS.all,
    queryFn: () => interviewsService.getInterviews(),
  });
}

export function useCreateInterview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      applicationId: string;
      round: string;
      scheduledAt: string;
      durationMinutes?: number;
      format?: "Video Call" | "Phone Screen" | "On-site";
      meetingLink?: string;
      interviewer?: string;
      locationOrPlatform?: string;
      notes?: string;
    }) => interviewsService.createInterview(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: INTERVIEW_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useMarkInterviewCompleted() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => interviewsService.markInterviewCompleted(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: INTERVIEW_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}
