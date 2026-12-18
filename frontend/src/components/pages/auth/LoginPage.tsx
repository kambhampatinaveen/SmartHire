import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Clock, Eye, EyeOff, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { loginSchema, type LoginFormValues } from "@/schemas/auth";
import { GoogleAuthButton } from "./GoogleAuthButton";

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    "Google login is not configured on the server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.",
  google_cancelled: "Google sign-in was cancelled.",
  google_state_invalid:
    "OAuth security state expired or mismatched (open the app on http://localhost:5173, not 127.0.0.1).",
  google_token_exchange_failed:
    "Google rejected the authorization code exchange. Verify GOOGLE_CLIENT_SECRET and redirect URI http://localhost:8000/api/v1/auth/google/callback in Google Cloud Console.",
  database_unavailable:
    "Database is not reachable. Start Docker Desktop, run 'docker compose up -d', and run 'alembic upgrade head' in backend/.",
  account_link_requires_verification:
    "An unverified password account already exists for this email. Sign in with your password instead.",
  google_email_not_verified: "Your Google account email is not verified.",
  google_auth_failed: "Could not complete Google sign-in. Please try again.",
};

export function LoginPage() {
  const { isAuthenticated, login, sessionExpired, clearSessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from || "/dashboard";

  useEffect(() => {
    const errCode = searchParams.get("error");
    if (errCode) {
      setServerError(
        GOOGLE_ERROR_MESSAGES[errCode] ?? "Authentication failed. Please try again.",
      );
      searchParams.delete("error");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  if (isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    clearSessionExpired();
    try {
      await login(values);
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Unable to sign in.");
    }
  };

  return (
    <div className="relative min-h-screen bg-[#0c0c0c] text-white">
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_65%_45%_at_50%_0%,rgba(61,129,227,0.18),transparent_65%)]"
        aria-hidden="true"
      />
      <PublicNavbar />

      <main className="relative z-10 mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:py-20">
        <LiquidGlassCard className="p-6 sm:p-8">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">Welcome back</h1>
            <p className="text-sm text-white/60">
              Sign in to track applications, interviews, and AI email updates.
            </p>
          </div>

          <div className="mt-6 space-y-5">
            {sessionExpired && !serverError ? (
              <Alert
                role="status"
                className="border-white/15 bg-white/[0.04] text-[#A4F4FD]"
              >
                <Clock className="size-4" aria-hidden="true" />
                <AlertDescription>
                  Your session expired. Please sign in again to continue.
                </AlertDescription>
              </Alert>
            ) : null}

            {serverError ? (
              <Alert variant="destructive" role="alert">
                <AlertCircle className="size-4" aria-hidden="true" />
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            ) : null}

            <GoogleAuthButton disabled={isSubmitting} />

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-white/10" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[#0c0c0c] px-2.5 text-white/50">Or with email</span>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="login-email" className="text-white/85">
                  Email
                </Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@university.edu"
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/35"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "login-email-error" : undefined}
                  {...register("email")}
                />
                {errors.email ? (
                  <p id="login-email-error" className="text-xs font-medium text-rose-400">
                    {errors.email.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password" className="text-white/85">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="h-11 border-white/10 bg-white/[0.03] pr-11 text-white placeholder:text-white/35 sm:h-10"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "login-password-error" : undefined}
                    {...register("password")}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="min-w-[44px] absolute top-0 right-0 h-full px-3 hover:bg-transparent"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4 text-white/60" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4 text-white/60" aria-hidden="true" />
                    )}
                  </Button>
                </div>
                {errors.password ? (
                  <p id="login-password-error" className="text-xs font-medium text-rose-400">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                className="w-full bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                    Signing in...
                  </>
                ) : (
                  "Sign in"
                )}
              </Button>
            </form>
          </div>

          <p className="mt-6 border-t border-white/10 pt-4 text-center text-sm text-white/60">
            Don&apos;t have an account?{" "}
            <Link to="/register" className="font-medium text-[#A4F4FD] hover:underline">
              Create one
            </Link>
          </p>
        </LiquidGlassCard>
      </main>
    </div>
  );
}
