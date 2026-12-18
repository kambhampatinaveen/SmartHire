import {
  Bell,
  Briefcase,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  MailCheck,
  Settings,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./BrandLogo";

export const APP_NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/applications", label: "Applications", icon: Briefcase },
  { to: "/job-openings", label: "Job Openings", icon: BriefcaseBusiness },
  { to: "/interviews", label: "Interviews", icon: CalendarDays },
  { to: "/email-review", label: "Email Review", icon: MailCheck },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

interface SidebarNavProps {
  unreadCount?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}

export function SidebarNav({
  unreadCount = 0,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}: SidebarNavProps) {
  return (
    <div className="flex h-full flex-col text-white">
      <div
        className={cn(
          "flex h-16 items-center border-b border-white/10",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        <BrandLogo to="/dashboard" compact={collapsed} />
        {onToggleCollapse ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden size-8 text-white/60 hover:bg-white/10 hover:text-white lg:inline-flex"
          >
            {collapsed ? (
              <ChevronRight className="size-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="size-4" aria-hidden="true" />
            )}
          </Button>
        ) : null}
      </div>

      <nav className="flex-1 space-y-1 p-3" aria-label="Main navigation">
        {APP_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  "flex items-center rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D81E3]",
                  collapsed ? "justify-center px-2" : "justify-between",
                  isActive
                    ? "border-[#3D81E3]/40 bg-[#3D81E3]/15 text-[#A4F4FD]"
                    : "border-transparent text-white/60 hover:bg-white/[0.05] hover:text-white",
                )
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {!collapsed ? <span>{item.label}</span> : null}
              </span>
              {!collapsed && item.to === "/notifications" && unreadCount > 0 ? (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#3D81E3] px-1.5 py-0.5 text-[11px] font-semibold text-white">
                  {unreadCount}
                </span>
              ) : null}
            </NavLink>
          );
        })}
      </nav>

      {!collapsed ? (
        <div className="border-t border-white/10 p-3.5">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="text-xs font-semibold text-[#A4F4FD]">Read-Only Sync</p>
            <p className="mt-1 text-xs leading-relaxed text-white/60">
              AI email scans run every 5 minutes once Gmail is connected in Settings.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
