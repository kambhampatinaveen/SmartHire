import { useState } from "react";
import {
  Bell,
  Briefcase,
  BriefcaseBusiness,
  CalendarDays,
  LayoutDashboard,
  MailCheck,
  MoreHorizontal,
  Settings,
} from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const PRIMARY_ITEMS = [
  { to: "/dashboard", label: "Dashboard", shortLabel: "Dashboard", icon: LayoutDashboard },
  { to: "/applications", label: "Applications", shortLabel: "Apps", icon: Briefcase },
  { to: "/job-openings", label: "Job Openings", shortLabel: "Openings", icon: BriefcaseBusiness },
  { to: "/interviews", label: "Interviews", shortLabel: "Interviews", icon: CalendarDays },
] as const;

const MORE_ITEMS = [
  { to: "/email-review", label: "Email Review", icon: MailCheck },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

interface MobileBottomNavProps {
  unreadCount: number;
}

export function MobileBottomNav({ unreadCount }: MobileBottomNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  const isMoreActive = MORE_ITEMS.some((item) => pathname.startsWith(item.to));

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0c0c0c]/95 backdrop-blur-xl md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-5 gap-1 px-1.5 py-1.5">
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors",
                    isActive
                      ? "bg-[#3D81E3]/20 text-[#A4F4FD]"
                      : "text-white/65 hover:bg-white/[0.05] hover:text-white",
                  )
                }
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate leading-tight">{item.shortLabel}</span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open more navigation pages"
            aria-expanded={moreOpen}
            className={cn(
              "relative flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors",
              isMoreActive || moreOpen
                ? "bg-[#3D81E3]/20 text-[#A4F4FD]"
                : "text-white/65 hover:bg-white/[0.05] hover:text-white",
            )}
          >
            <MoreHorizontal className="size-4 shrink-0" aria-hidden="true" />
            <span className="leading-tight">More</span>
            {unreadCount > 0 ? (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-3 size-2 rounded-full bg-[#00d2ff]"
              />
            ) : null}
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl border-white/10 bg-[#0e1014]/95 px-4 pt-5 text-white backdrop-blur-xl md:hidden"
          style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
        >
          <SheetHeader className="pb-3 text-left">
            <SheetTitle className="text-base font-semibold text-white">More Pages</SheetTitle>
          </SheetHeader>
          <div className="space-y-2">
            {MORE_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "flex min-h-[48px] items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium transition-colors",
                      isActive
                        ? "border-[#3D81E3]/45 bg-[#3D81E3]/15 text-[#A4F4FD]"
                        : "border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/[0.06] hover:text-white",
                    )
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.to === "/notifications" && unreadCount > 0 ? (
                    <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-[#3D81E3] px-2 py-0.5 text-xs font-semibold text-white">
                      {unreadCount}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
