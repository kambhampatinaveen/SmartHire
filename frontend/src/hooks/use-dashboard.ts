import { useQuery } from "@tanstack/react-query";
import * as dashboardService from "@/services/dashboard.service";

export const DASHBOARD_KEYS = {
  summary: ["dashboard", "summary"] as const,
};

export function useDashboardSummary() {
  return useQuery({
    queryKey: DASHBOARD_KEYS.summary,
    queryFn: () => dashboardService.getDashboardSummary(),
  });
}
