import { useQuery } from "@tanstack/react-query";
import * as dashboardService from "@/services/dashboard.service";

export const DASHBOARD_KEYS = {
  summary: ["dashboard", "summary"] as const,
};

export function useDashboardSummary() {
  return useQuery({
    queryKey: DASHBOARD_KEYS.summary,
    queryFn: () => dashboardService.getDashboardSummary(),
    refetchInterval: (query) => {
      const health = query.state.data?.gmailHealth;
      if (health?.backfillStatus === "running") return 4000;
      if (health?.backfillStatus === "paused_rate_limit" && health.rateLimitResetAt) {
        const ms = new Date(health.rateLimitResetAt).getTime() - Date.now();
        if (ms > 0 && ms <= 5 * 60_000) return 15_000;
      }
      return false;
    },
  });
}
