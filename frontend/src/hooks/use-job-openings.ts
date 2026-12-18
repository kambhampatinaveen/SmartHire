import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as jobOpeningsService from "@/services/job-openings.service";
import type { JobOpeningStatus } from "@/types";

export const JOB_OPENINGS_KEYS = {
  all: ["job-openings"] as const,
  list: (filters: { source?: string; status?: string; search?: string }) =>
    ["job-openings", filters] as const,
};

export function useJobOpenings(filters: {
  source?: string;
  status?: string;
  search?: string;
}) {
  return useQuery({
    queryKey: JOB_OPENINGS_KEYS.list(filters),
    queryFn: () => jobOpeningsService.getJobOpenings(filters),
  });
}

export function useUpdateJobOpeningStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: Exclude<JobOpeningStatus, "applied">;
    }) => jobOpeningsService.updateJobOpeningStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: JOB_OPENINGS_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useMarkJobOpeningApplied() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => jobOpeningsService.markJobOpeningApplied(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: JOB_OPENINGS_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}
