import type { JobOpening, JobOpeningStatus } from "@/types";
import { apiRequest } from "./api-client";

export async function getJobOpenings(filters?: {
  source?: string;
  status?: string;
  search?: string;
}): Promise<JobOpening[]> {
  const params = new URLSearchParams();
  if (filters?.source && filters.source !== "all") params.set("source", filters.source);
  if (filters?.status && filters.status !== "all") params.set("status", filters.status);
  if (filters?.search?.trim()) params.set("search", filters.search.trim());
  const qs = params.toString();
  return apiRequest<JobOpening[]>(`/job-openings${qs ? `?${qs}` : ""}`);
}

export async function updateJobOpeningStatus(
  id: string,
  status: Exclude<JobOpeningStatus, "applied">,
): Promise<JobOpening> {
  return apiRequest<JobOpening>(`/job-openings/${id}`, {
    method: "PATCH",
    body: { status },
  });
}

export async function markJobOpeningApplied(id: string): Promise<JobOpening> {
  return apiRequest<JobOpening>(`/job-openings/${id}/mark-applied`, {
    method: "POST",
  });
}
