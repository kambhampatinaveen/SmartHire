import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/use-auth";
import {
  useNotificationsWebSocket,
  useUnreadNotificationCount,
} from "@/hooks/use-notifications";
import { cn } from "@/lib/utils";
import { MobileBottomNav } from "./MobileBottomNav";
import { SidebarNav } from "./SidebarNav";
import { TopNavbar } from "./TopNavbar";

export function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { isAuthenticated } = useAuth();
  const { data: unreadCount = 0 } = useUnreadNotificationCount();
  useNotificationsWebSocket(isAuthenticated);

  return (
    <div className="relative min-h-screen bg-[#0c0c0c] text-white">
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_75%_40%_at_65%_0%,rgba(61,129,227,0.12),transparent_60%)]"
        aria-hidden="true"
      />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[#3D81E3] focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <div className="relative z-10 flex min-h-screen">
        <aside
          className={cn(
            "hidden shrink-0 border-r border-white/10 bg-white/[0.015] backdrop-blur-md transition-[width] duration-200 lg:block",
            sidebarCollapsed ? "w-20" : "w-64",
          )}
        >
          <div className="sticky top-0 h-screen">
            <SidebarNav
              unreadCount={unreadCount}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
            />
          </div>
        </aside>

        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent
            side="left"
            className="w-64 border-white/10 bg-[#0c0c0c]/95 p-0 text-white backdrop-blur-xl"
          >
            <SheetTitle className="sr-only">Navigation menu</SheetTitle>
            <SidebarNav
              unreadCount={unreadCount}
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <TopNavbar
            unreadCount={unreadCount}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
          <main
            id="main-content"
            className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24 md:pb-6 lg:p-8"
          >
            <div className="mx-auto max-w-6xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      <MobileBottomNav unreadCount={unreadCount} />
    </div>
  );
}
