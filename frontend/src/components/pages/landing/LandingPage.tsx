import { useState } from "react";
import {
  ArrowRight,
  BellRing,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  LayoutDashboard,
  Lock,
  MailCheck,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { motion } from "motion/react";
import { Link } from "react-router-dom";
import { LiquidGlassCard } from "@/components/common/LiquidGlassCard";
import { StatusBadge } from "@/components/common/StatusBadge";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/types";

const HERO_BACKGROUND_VIDEO_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260508_064122_c4750c0e-7476-4b44-94a2-a85a65c63bf2.mp4";

interface SampleApplication {
  id: string;
  company: string;
  role: string;
  location: string;
  status: ApplicationStatus;
  updatedLabel: string;
  confidence: string;
  aiSummary: string;
  emailSubject: string;
  nextStep: string;
}

const SAMPLE_APPLICATIONS: SampleApplication[] = [
  {
    id: "sample-1",
    company: "Northstar Labs",
    role: "Frontend Engineering Intern",
    location: "San Francisco · Hybrid",
    status: "Interview Scheduled",
    updatedLabel: "Sample · 2h ago",
    confidence: "94% confidence",
    emailSubject: "Technical Pairing Screen — Calendar Invite",
    aiSummary:
      "Recruiter confirmed advancement to a 45-minute live React + TypeScript screen and included a Google Meet scheduling window.",
    nextStep: "Prep UI state & accessibility walkthrough before Friday 2:00 PM.",
  },
  {
    id: "sample-2",
    company: "Meridian Cloud",
    role: "Software Engineer, University Grad",
    location: "Seattle · Hybrid",
    status: "Shortlisted",
    updatedLabel: "Sample · 1d ago",
    confidence: "89% confidence",
    emailSubject: "Next steps after your online assessment",
    aiSummary:
      "Hiring team reviewed your assessment submission and moved your application to recruiter review.",
    nextStep: "Watch inbox for intro call slots.",
  },
  {
    id: "sample-3",
    company: "Harbor Systems",
    role: "Product Engineer",
    location: "Remote",
    status: "Offered",
    updatedLabel: "Sample · 3d ago",
    confidence: "97% confidence",
    emailSubject: "Offer Summary & Compensation Packet",
    aiSummary:
      "Formal offer details detected in email attachment with response deadline noted for next week.",
    nextStep: "Review offer terms and confirm response date.",
  },
  {
    id: "sample-4",
    company: "Kestrel AI",
    role: "Full-Stack Developer, Early Career",
    location: "New York · On-site",
    status: "Applied",
    updatedLabel: "Sample · 4d ago",
    confidence: "74% confidence",
    emailSubject: "We received your application",
    aiSummary:
      "Automated confirmation receipt logged; awaiting initial recruiter screening.",
    nextStep: "Follow up if no response in 10 days.",
  },
];

const GROUPED_SAMPLE_STATUS: Record<ApplicationStatus, string[]> = {
  Applied: ["Kestrel AI · Full-Stack Developer", "Relay Studio · Web Intern"],
  Shortlisted: ["Meridian Cloud · University Grad"],
  "Interview Scheduled": ["Northstar Labs · Frontend Intern"],
  Offered: ["Harbor Systems · Product Engineer"],
  Rejected: ["Beacon Data · Frontend I"],
};

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Track roles or link Gmail",
    description:
      "Add applications manually or connect your Gmail account with read-only OAuth access so SmartHire can watch for recruiter replies.",
  },
  {
    step: "02",
    title: "AI extracts status updates",
    description:
      "Every new recruitment email is classified into structured JSON with a confidence score — skipping messages already processed.",
  },
  {
    step: "03",
    title: "Confirm & stay ahead of interviews",
    description:
      "Uncertain detections wait in Email Review for your approval while upcoming interviews trigger timely reminders.",
  },
] as const;

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [selectedId, setSelectedId] = useState<string>(SAMPLE_APPLICATIONS[0].id);
  const selectedApp =
    SAMPLE_APPLICATIONS.find((item) => item.id === selectedId) ?? SAMPLE_APPLICATIONS[0];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0c0c0c] text-white">
      {/* Fullscreen Hero Video + Dark Gradient Fallback */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0c0c0c]">
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_80%_55%_at_50%_-10%,rgba(61,129,227,0.28),transparent_65%),radial-gradient(ellipse_50%_40%_at_80%_20%,rgba(0,210,255,0.14),transparent_60%)]"
          aria-hidden="true"
        />
        <video
          className="h-full w-full object-cover opacity-35"
          src={HERO_BACKGROUND_VIDEO_URL}
          autoPlay
          loop
          muted
          playsInline
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-[#0c0c0c]/60 via-[#0c0c0c]/75 to-[#0c0c0c]"
          aria-hidden="true"
        />
      </div>

      <div className="relative z-10">
        <PublicNavbar showLandingLinks />

        <main>
          {/* Hero */}
          <section className="mx-auto max-w-6xl px-4 pt-16 pb-14 sm:px-6 sm:pt-24 sm:pb-20">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: "easeOut" }}
              className="mx-auto max-w-3xl text-center"
            >
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1 text-xs font-medium text-[#A4F4FD]">
                <Sparkles className="size-3.5 text-[#00d2ff]" aria-hidden="true" />
                <span>Built for students &amp; job seekers</span>
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl sm:leading-[1.06]">
                <span className="block">Your job hunt.</span>
                <span className="headline-shine mt-1" data-text="Organised.">
                  Organised.
                </span>
              </h1>

              <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-white/60 sm:text-lg">
                Track every application, catch recruiter emails automatically, review AI status suggestions, and never miss an interview deadline.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Button
                  asChild
                  size="lg"
                  className="bg-[#3D81E3] px-7 text-white shadow-[0_0_30px_rgba(61,129,227,0.45)] hover:bg-[#3D81E3]/90"
                >
                  <Link to={isAuthenticated ? "/dashboard" : "/register"}>
                    {isAuthenticated ? "Open Dashboard" : "Get started"}
                    <ArrowRight className="ml-2 size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="border-white/10 bg-white/[0.02] text-white hover:bg-white/[0.07]"
                >
                  <a href="#features">Explore features</a>
                </Button>
              </div>
            </motion.div>

            {/* Dashboard Mockup in a Liquid-Glass Window */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.12, ease: "easeOut" }}
              className="mt-14"
            >
              <LiquidGlassCard className="overflow-hidden p-3 sm:p-5">
                {/* Window Chrome */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full bg-white/25" aria-hidden="true" />
                    <span className="size-2.5 rounded-full bg-white/25" aria-hidden="true" />
                    <span className="size-2.5 rounded-full bg-white/25" aria-hidden="true" />
                    <span className="ml-2 text-xs font-medium text-white/60">
                      SmartHire Workspace
                    </span>
                  </div>
                  <Badge
                    variant="outline"
                    className="border-[#00d2ff]/40 bg-[#00d2ff]/10 text-[11px] font-medium text-[#A4F4FD]"
                  >
                    Sample data preview
                  </Badge>
                </div>

                {/* Window Body: Sidebar + Application List + Detail Panel */}
                <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-12">
                  {/* Mock Sidebar */}
                  <div className="hidden min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3 lg:col-span-3 lg:block">
                    <div className="space-y-1 text-xs">
                      {[
                        { icon: LayoutDashboard, label: "Dashboard", active: false },
                        { icon: Briefcase, label: "Applications", active: true },
                        { icon: CalendarClock, label: "Interviews", active: false },
                        { icon: MailCheck, label: "Email Review", active: false },
                        { icon: BellRing, label: "Notifications", active: false },
                        { icon: Settings, label: "Settings", active: false },
                      ].map((nav) => {
                        const Icon = nav.icon;
                        return (
                          <div
                            key={nav.label}
                            className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 ${
                              nav.active
                                ? "bg-[#3D81E3]/20 font-medium text-[#A4F4FD]"
                                : "text-white/60"
                            }`}
                          >
                            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>{nav.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mock Application List */}
                  <div className="min-w-0 space-y-2 lg:col-span-5">
                    <div className="flex items-center justify-between px-1 pb-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-white/60">
                        Applications (Sample)
                      </p>
                      <span className="text-[11px] text-[#A4F4FD]">Click a row</span>
                    </div>
                    {SAMPLE_APPLICATIONS.map((item) => {
                      const active = item.id === selectedApp.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className={`w-full min-w-0 rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? "border-[#3D81E3]/60 bg-[#3D81E3]/15"
                              : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-white">
                                {item.company}
                              </p>
                              <p className="truncate text-xs text-white/60">{item.role}</p>
                            </div>
                            <StatusBadge status={item.status} />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Mock Detail Panel + AI Summary Card */}
                  <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-4 lg:col-span-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-white/60">{selectedApp.updatedLabel}</p>
                        <h2 className="mt-0.5 text-base font-bold text-white">
                          {selectedApp.company}
                        </h2>
                        <p className="text-xs text-white/75">{selectedApp.role}</p>
                      </div>
                      <StatusBadge status={selectedApp.status} />
                    </div>

                    <p className="mt-2 text-xs text-white/60">{selectedApp.location}</p>

                    <div className="mt-4 rounded-xl border border-[#00d2ff]/30 bg-gradient-to-br from-[#3D81E3]/15 to-[#00d2ff]/5 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A4F4FD]">
                          <Sparkles className="size-3.5 text-[#00d2ff]" aria-hidden="true" />
                          AI summary
                        </span>
                        <span className="text-[11px] font-medium text-[#A4F4FD]">
                          {selectedApp.confidence}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-medium text-white">
                        {selectedApp.emailSubject}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-white/70">
                        {selectedApp.aiSummary}
                      </p>
                    </div>

                    <div className="mt-4 rounded-lg border border-white/10 bg-black/30 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                        Next step
                      </p>
                      <p className="mt-1 text-xs text-white/80">{selectedApp.nextStep}</p>
                    </div>
                  </div>
                </div>
              </LiquidGlassCard>
            </motion.div>
          </section>

          {/* Feature Section: Never miss an update. */}
          <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="grid items-start gap-10 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#00d2ff]">
                  Pipeline Clarity
                </p>
                <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  Never miss an update.
                </h2>
                <p className="text-sm leading-relaxed text-white/60 sm:text-base">
                  Keep applications grouped cleanly by recruitment stage while background email scanning surfaces replies and interview invites before deadlines slip past.
                </p>

                <div className="space-y-3 pt-2 text-sm text-white/80">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-[#00d2ff]"
                      aria-hidden="true"
                    />
                    <span>Table and Kanban views with side-panel notes and timelines.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-[#00d2ff]"
                      aria-hidden="true"
                    />
                    <span>
                      Real-time WebSocket notifications for interview reminders and AI matches.
                    </span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CalendarClock
                      className="mt-0.5 size-4 shrink-0 text-[#A4F4FD]"
                      aria-hidden="true"
                    />
                    <span>
                      Two-way Google Calendar sync{" "}
                      <Badge
                        variant="outline"
                        className="ml-1.5 border-white/15 bg-white/5 text-[10px] text-white/70"
                      >
                        Coming soon
                      </Badge>
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <LiquidGlassCard className="p-5 sm:p-6">
                  <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <p className="text-sm font-semibold text-white">
                      Applications Grouped by Status
                    </p>
                    <span className="text-xs text-white/60">Sample grouping</span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {APPLICATION_STATUSES.map((status) => (
                      <div
                        key={status}
                        className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge status={status} />
                          <span className="text-xs text-white/50">
                            {GROUPED_SAMPLE_STATUS[status].length}
                          </span>
                        </div>
                        <ul className="mt-3 space-y-1.5">
                          {GROUPED_SAMPLE_STATUS[status].map((entry) => (
                            <li
                              key={entry}
                              className="truncate rounded-md border border-white/5 bg-black/30 px-2.5 py-1.5 text-xs text-white/80"
                            >
                              {entry}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </LiquidGlassCard>
              </div>
            </div>
          </section>

          {/* How It Works */}
          <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#00d2ff]">
                How it works
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-white">
                Three steps from inbox to interview
              </h2>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <LiquidGlassCard key={step.step} className="p-6">
                  <span className="inline-flex rounded-md border border-[#3D81E3]/40 bg-[#3D81E3]/15 px-2.5 py-1 text-xs font-bold text-[#A4F4FD]">
                    Step {step.step}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">
                    {step.description}
                  </p>
                </LiquidGlassCard>
              ))}
            </div>
          </section>

          {/* Gmail Privacy Section */}
          <section id="privacy" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <LiquidGlassCard className="p-6 sm:p-10">
              <div className="grid items-center gap-8 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-7">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#A4F4FD]">
                    <ShieldCheck className="size-4 text-[#00d2ff]" aria-hidden="true" />
                    <span>Gmail Privacy</span>
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    Read-only Gmail access, kept separate from login.
                  </h2>
                  <p className="text-sm leading-relaxed text-white/60 sm:text-base">
                    Signing in with Google uses only your basic identity (`openid`, `email`, `profile`). Connecting Gmail for email scanning is a separate opt-in step in Settings with strict read-only permissions.
                  </p>
                </div>

                <ul className="space-y-3 text-sm text-white/80 lg:col-span-5">
                  <li className="flex items-start gap-2.5">
                    <Lock className="mt-0.5 size-4 shrink-0 text-[#00d2ff]" aria-hidden="true" />
                    <span>
                      OAuth tokens are encrypted at rest and never exposed in browser URLs or storage.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <MailCheck
                      className="mt-0.5 size-4 shrink-0 text-[#A4F4FD]"
                      aria-hidden="true"
                    />
                    <span>SmartHire cannot send, edit, or delete messages in your Gmail inbox.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Sparkles
                      className="mt-0.5 size-4 shrink-0 text-[#3D81E3]"
                      aria-hidden="true"
                    />
                    <span>
                      Email bodies are treated as untrusted data and low-confidence updates wait for your confirmation.
                    </span>
                  </li>
                </ul>
              </div>
            </LiquidGlassCard>
          </section>

          {/* Final CTA */}
          <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <LiquidGlassCard className="flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center sm:p-10">
              <div className="space-y-2">
                <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Ready to take control of your job hunt?
                </h2>
                <p className="text-sm text-white/60 sm:text-base">
                  Create your account in seconds with email or Continue with Google.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  asChild
                  variant="outline"
                  className="border-white/10 bg-white/[0.03] text-white hover:bg-white/10"
                >
                  <Link to="/login">Login</Link>
                </Button>
                <Button
                  asChild
                  className="bg-[#3D81E3] text-white shadow-[0_0_24px_rgba(61,129,227,0.45)] hover:bg-[#3D81E3]/90"
                >
                  <Link to={isAuthenticated ? "/dashboard" : "/register"}>
                    {isAuthenticated ? "Open Dashboard" : "Get started"}
                    <ArrowRight className="ml-2 size-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </LiquidGlassCard>
          </section>
        </main>

        <footer className="border-t border-white/10 bg-[#0c0c0c]/90 py-8">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-white/60 sm:flex-row sm:px-6">
            <p className="font-medium text-white">SmartHire — Job Application Tracker</p>
            <div className="flex items-center gap-5">
              <a href="#features" className="hover:text-white">
                Features
              </a>
              <a href="#how-it-works" className="hover:text-white">
                How it works
              </a>
              <a href="#privacy" className="hover:text-white">
                Privacy
              </a>
              <Link to="/login" className="hover:text-white">
                Login
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
