import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as applicationsService from "@/services/applications.service";
import type { ApplicationsQueryParams } from "@/services/applications.service";
import type { CreateApplicationInput, UpdateApplicationInput } from "@/types";

export const APPLICATION_KEYS = {
  all: ["applications"] as const,
  list: (params: ApplicationsQueryParams) => ["applications", "list", params] as const,
  detail: (id: string) => ["applications", "detail", id] as const,
};

export function useApplications(params: ApplicationsQueryParams = {}) {
  return useQuery({
    queryKey: APPLICATION_KEYS.list(params),
    queryFn: () => applicationsService.getApplications(params),
  });
}

export function useApplication(id: string | undefined) {
  return useQuery({
    queryKey: APPLICATION_KEYS.detail(id ?? ""),
    queryFn: () => applicationsService.getApplicationById(id ?? ""),
    enabled: Boolean(id),
  });
}

export function useCreateApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateApplicationInput) => applicationsService.createApplication(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: APPLICATION_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useUpdateApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateApplicationInput }) =>
      applicationsService.updateApplication(id, input),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: APPLICATION_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: APPLICATION_KEYS.detail(variables.id) });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useDeleteApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => applicationsService.deleteApplication(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: APPLICATION_KEYS.all });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["interviews"] });
    },
  });
}
