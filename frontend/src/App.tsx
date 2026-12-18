import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { LoadingState } from "@/components/common/LoadingState";
import { AppLayout } from "@/components/layout/AppLayout";
import { ApplicationDetailsPage } from "@/components/pages/applications/ApplicationDetailsPage";
import { ApplicationsPage } from "@/components/pages/applications/ApplicationsPage";
import { LoginPage } from "@/components/pages/auth/LoginPage";
import { RegisterPage } from "@/components/pages/auth/RegisterPage";
import { DashboardPage } from "@/components/pages/dashboard/DashboardPage";
import { EmailReviewPage } from "@/components/pages/email-review/EmailReviewPage";
import { InterviewsPage } from "@/components/pages/interviews/InterviewsPage";
import { JobOpeningsPage } from "@/components/pages/job-openings/JobOpeningsPage";
import { LandingPage } from "@/components/pages/landing/LandingPage";
import { NotificationsPage } from "@/components/pages/notifications/NotificationsPage";
import { SettingsPage } from "@/components/pages/settings/SettingsPage";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { ThemeProvider } from "@/hooks/use-theme";
import { queryClient } from "@/lib/query-client";

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <LoadingState variant="detail" label="Checking session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/applications" element={<ApplicationsPage />} />
        <Route path="/applications/:id" element={<ApplicationDetailsPage />} />
        <Route path="/job-openings" element={<JobOpeningsPage />} />
        <Route path="/interviews" element={<InterviewsPage />} />
        <Route path="/email-review" element={<EmailReviewPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
