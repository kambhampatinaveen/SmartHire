import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { registerSchema, type RegisterFormValues } from "@/schemas/auth";
import { GoogleAuthButton } from "./GoogleAuthButton";

export function RegisterPage() {
  const { isAuthenticated, register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      universityOrTitle: "",
      targetRole: "",
      password: "",
      confirmPassword: "",
    },
  });

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      await registerAccount({
        fullName: values.fullName,
        email: values.email,
        universityOrTitle: values.universityOrTitle,
        targetRole: values.targetRole,
        password: values.password,
      });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Could not create account.");
    }
  };

  return (
    <div className="relative min-h-screen bg-[#0c0c0c] text-white">
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_65%_45%_at_50%_0%,rgba(61,129,227,0.18),transparent_65%)]"
        aria-hidden="true"
      />
      <PublicNavbar />

      <main className="relative z-10 mx-auto flex max-w-md flex-col justify-center px-4 py-10 sm:py-16">
        <LiquidGlassCard className="p-6 sm:p-8">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">Create your account</h1>
            <p className="text-sm text-white/60">
              Start tracking job applications and interview milestones in one place.
            </p>
          </div>

          <div className="mt-6 space-y-4">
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
                <span className="bg-[#0c0c0c] px-2.5 text-white/50">Or register with email</span>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="reg-name" className="text-white/85">
                  Full name
                </Label>
                <Input
                  id="reg-name"
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/35"
                  aria-invalid={Boolean(errors.fullName)}
                  aria-describedby={errors.fullName ? "reg-name-error" : undefined}
                  {...register("fullName")}
                />
                {errors.fullName ? (
                  <p id="reg-name-error" className="text-xs font-medium text-rose-400">
                    {errors.fullName.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-email" className="text-white/85">
                  Email
                </Label>
                <Input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  placeholder="alex@university.edu"
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/35"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "reg-email-error" : undefined}
                  {...register("email")}
                />
                {errors.email ? (
                  <p id="reg-email-error" className="text-xs font-medium text-rose-400">
                    {errors.email.message}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-title" className="text-white/85">
                    University / Title
                  </Label>
                  <Input
                    id="reg-title"
                    placeholder="B.S. CS ’27"
                    className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/35"
                    {...register("universityOrTitle")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-role" className="text-white/85">
                    Target role
                  </Label>
                  <Input
                    id="reg-role"
                    placeholder="Frontend Intern"
                    className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/35"
                    {...register("targetRole")}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-password" className="text-white/85">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="At least 8 chars, 1 uppercase, 1 number"
                    className="border-white/10 bg-white/[0.03] pr-10 text-white placeholder:text-white/35"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "reg-password-error" : undefined}
                    {...register("password")}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-0 right-0 h-full px-3 hover:bg-transparent"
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
                  <p id="reg-password-error" className="text-xs font-medium text-rose-400">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-confirm" className="text-white/85">
                  Confirm password
                </Label>
                <Input
                  id="reg-confirm"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/35"
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={errors.confirmPassword ? "reg-confirm-error" : undefined}
                  {...register("confirmPassword")}
                />
                {errors.confirmPassword ? (
                  <p id="reg-confirm-error" className="text-xs font-medium text-rose-400">
                    {errors.confirmPassword.message}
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
                    Creating account...
                  </>
                ) : (
                  "Create account"
                )}
              </Button>
            </form>
          </div>

          <p className="mt-6 border-t border-white/10 pt-4 text-center text-sm text-white/60">
            Already have an account?{" "}
            <Link to="/login" className="font-medium text-[#A4F4FD] hover:underline">
              Sign in
            </Link>
          </p>
        </LiquidGlassCard>
      </main>
    </div>
  );
}
