import type { DashboardSummary } from "@/types";
import { apiRequest } from "./api-client";

export async function getDashboardSummary(): Promise<DashboardSummary> {
  return apiRequest<DashboardSummary>("/dashboard/summary");
}
