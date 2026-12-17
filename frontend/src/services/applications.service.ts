import type {
  Application,
  ApplicationStatus,
  CreateApplicationInput,
  UpdateApplicationInput,
} from "@/types";
import { apiRequest } from "./api-client";

export type ApplicationSortField = "appliedDate" | "updatedAt" | "company" | "status";
export type SortDirection = "asc" | "desc";

export interface ApplicationsQueryParams {
  search?: string;
  status?: ApplicationStatus | "All";
  sortBy?: ApplicationSortField;
  sortDir?: SortDirection;
}

export async function getApplications(
  params: ApplicationsQueryParams = {},
): Promise<Application[]> {
  const query = new URLSearchParams();
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.status && params.status !== "All") query.set("status", params.status);
  if (params.sortBy) query.set("sort_by", params.sortBy);
  if (params.sortDir) query.set("sort_dir", params.sortDir);

  const qs = query.toString();
  return apiRequest<Application[]>(`/applications${qs ? `?${qs}` : ""}`);
}

export async function getApplicationById(id: string): Promise<Application> {
  return apiRequest<Application>(`/applications/${id}`);
}

export async function createApplication(input: CreateApplicationInput): Promise<Application> {
  return apiRequest<Application>("/applications", {
    method: "POST",
    body: input,
  });
}

export async function updateApplication(
  id: string,
  input: UpdateApplicationInput,
): Promise<Application> {
  return apiRequest<Application>(`/applications/${id}`, {
    method: "PATCH",
    body: input,
  });
}

export async function deleteApplication(id: string): Promise<void> {
  await apiRequest<void>(`/applications/${id}`, {
    method: "DELETE",
  });
}
