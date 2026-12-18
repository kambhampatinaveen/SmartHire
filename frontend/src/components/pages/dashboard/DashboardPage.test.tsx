import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardPage } from "./DashboardPage";
import * as dashboardService from "@/services/dashboard.service";
import * as settingsService from "@/services/settings.service";
import type { DashboardSummary } from "@/types";

vi.mock("@/services/dashboard.service", () => ({
  getDashboardSummary: vi.fn(),
}));

vi.mock("@/services/settings.service", () => ({
  rescanGmail: vi.fn(),
  getSettings: vi.fn(),
  updateProfile: vi.fn(),
  getGmailAuthUrl: vi.fn(),
  recordGmailConsent: vi.fn(),
  syncGmailNow: vi.fn(),
  toggleAutoScan: vi.fn(),
  disconnectGmail: vi.fn(),
  deleteMyData: vi.fn(),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: { id: "u-1", fullName: "Test Student", email: "student@example.edu" },
    refreshUser: vi.fn(),
  }),
}));

function buildSummary(overrides?: Partial<NonNullable<DashboardSummary["gmailHealth"]>>): DashboardSummary {
  return {
    totalApplications: 4,
    countsByStatus: {
      Applied: 2,
      Shortlisted: 1,
      "Interview Scheduled": 1,
      Offered: 0,
      Rejected: 0,
    },
    pendingEmailReviews: 0,
    newJobOpeningsCount: 3,
    upcomingInterviews: [],
    recentActivity: [],
    gmailHealth: {
      connected: true,
      email: "student.personal@gmail.com",
      connectionStatus: "connected",
      autoScanEnabled: true,
      scopes: "https://www.googleapis.com/auth/gmail.readonly",
      privacyConsentedAt: "2026-12-18T10:00:00Z",
      backfillStatus: "running",
      backfillScannedCount: 250,
      backfillFoundCount: 12,
      backfillTotalEstimate: 201,
      backfillStartedAt: "2026-12-18T10:05:00Z",
      backfillCompletedAt: null,
      backfillLastHeartbeat: "2026-12-18T10:06:00Z",
      lastSyncedAt: null,
      lastError: null,
      lastErrorCode: null,
      ...overrides,
    },
  };
}

function renderDashboard(queryClient: QueryClient) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("DashboardPage backfill banner state & persistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("hides scanning banner when completed, shows one-time completion banner, and stays gone on page reload", async () => {
    const runningData = buildSummary({
      backfillStatus: "running",
      backfillScannedCount: 250,
      backfillFoundCount: 12,
      backfillTotalEstimate: 201,
    });
    const completedData = buildSummary({
      backfillStatus: "completed",
      backfillScannedCount: 250,
      backfillFoundCount: 12,
      backfillTotalEstimate: 250,
      backfillCompletedAt: "2026-12-18T10:07:30Z",
    });

    const getSummaryMock = vi.mocked(dashboardService.getDashboardSummary);
    getSummaryMock.mockResolvedValueOnce(runningData).mockResolvedValue(completedData);

    const qc1 = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const firstMount = renderDashboard(qc1);

    await screen.findByText("Scanning previous Gmail messages in the background");
    // Must not show contradictory "0 estimated remaining" when scanned > approximate estimate
    expect(screen.queryByText(/0 estimated remaining/i)).not.toBeInTheDocument();

    // Simulate poll completing -> invalidates and loads completed state
    await qc1.invalidateQueries({ queryKey: ["dashboard"] });

    await waitFor(() => {
      expect(
        screen.queryByText("Scanning previous Gmail messages in the background"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText("Scan complete: 12 updates found")).toBeInTheDocument();

    // Simulate full page reload (unmount React tree + create brand-new QueryClient, keeping localStorage)
    firstMount.unmount();

    const qc2 = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderDashboard(qc2);

    await screen.findByText("Total Applications");
    expect(
      screen.queryByText("Scanning previous Gmail messages in the background"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Scan complete:/i)).not.toBeInTheDocument();
  });

  it("shows failed banner with Retry button when backfill status is failed", async () => {
    const failedData = buildSummary({
      backfillStatus: "failed",
      lastError: "Worker stalled without heartbeat",
      lastErrorCode: "stale_worker_timeout",
    });
    vi.mocked(dashboardService.getDashboardSummary).mockResolvedValue(failedData);
    vi.mocked(settingsService.rescanGmail).mockResolvedValue({
      connected: true,
      email: "student.personal@gmail.com",
      lastSyncedAt: null,
      autoScanEnabled: true,
      backfillStatus: "running",
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderDashboard(qc);

    await screen.findByText("Previous Gmail scan did not finish");
    expect(screen.getByText("Worker stalled without heartbeat")).toBeInTheDocument();
    const retryBtn = screen.getByRole("button", { name: /retry/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(settingsService.rescanGmail).toHaveBeenCalledTimes(1);
    });
  });

  it("shows calm auto-resume banner when backfill is paused for Groq rate limit (not red error)", async () => {
    const pausedData = buildSummary({
      backfillStatus: "paused_rate_limit",
      backfillScannedCount: 45,
      backfillFoundCount: 7,
      rateLimitResetAt: "2026-12-18T18:30:00Z",
      lastError: "GroqRateLimit429",
      lastErrorCode: "GroqRateLimit429",
    });
    vi.mocked(dashboardService.getDashboardSummary).mockResolvedValue(pausedData);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderDashboard(qc);

    await screen.findByText(/Scan paused: waiting for the AI limit to reset, resuming automatically/i);
    expect(screen.getByText(/Scanned 45 messages · Found 7 updates/i)).toBeInTheDocument();
    expect(screen.queryByText("Previous Gmail scan did not finish")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });
});
