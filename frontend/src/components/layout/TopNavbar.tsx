import { useState, type FormEvent } from "react";
import { Bell, LogOut, Menu, Search, Settings, User as UserIcon, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { BrandLogo } from "./BrandLogo";

interface TopNavbarProps {
  unreadCount: number;
  onOpenMobileMenu: () => void;
}

export function TopNavbar({ unreadCount, onOpenMobileMenu }: TopNavbarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [globalQuery, setGlobalQuery] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = globalQuery.trim();
    setMobileSearchOpen(false);
    navigate(trimmed ? `/applications?q=${encodeURIComponent(trimmed)}` : "/applications");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0c0c0c]/90 px-3 backdrop-blur-md sm:px-6">
      {mobileSearchOpen ? (
        <form
          onSubmit={handleSearchSubmit}
          className="flex h-14 items-center gap-2 md:hidden"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/45"
              aria-hidden="true"
            />
            <Input
              type="search"
              autoFocus
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search company, role, location..."
              aria-label="Search applications globally"
              className="h-11 border-white/15 bg-white/[0.04] pl-9 text-sm text-white placeholder:text-white/40 focus-visible:border-[#3D81E3]"
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileSearchOpen(false)}
            aria-label="Close search"
            className="min-h-[44px] min-w-[44px] shrink-0 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="size-5" aria-hidden="true" />
          </Button>
        </form>
      ) : null}

      <div
        className={
          mobileSearchOpen
            ? "hidden h-16 items-center justify-between gap-3 md:flex"
            : "flex h-14 items-center justify-between gap-2 md:h-16 md:gap-3"
        }
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-3">
          {/* Tablet drawer button (phones use bottom nav + More drawer) */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden min-h-[44px] min-w-[44px] shrink-0 text-white/80 hover:bg-white/10 hover:text-white md:inline-flex lg:hidden"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
          >
            <Menu className="size-5" aria-hidden="true" />
          </Button>

          {/* Compact brand on phones where desktop sidebar isn't visible */}
          <div className="md:hidden">
            <BrandLogo to="/dashboard" />
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="relative hidden w-full max-w-sm md:block"
          >
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/45"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search applications..."
              aria-label="Search applications globally"
              className="h-9 border-white/10 bg-white/[0.03] pl-9 text-sm text-white placeholder:text-white/40 focus-visible:border-[#3D81E3]"
            />
          </form>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileSearchOpen(true)}
            aria-label="Open search"
            className="min-h-[44px] min-w-[44px] text-white/80 hover:bg-white/10 hover:text-white md:hidden"
          >
            <Search className="size-4" aria-hidden="true" />
          </Button>

          <Button
            asChild
            variant="ghost"
            size="icon"
            className="relative min-h-[44px] min-w-[44px] text-white/80 hover:bg-white/10 hover:text-white md:min-h-9 md:min-w-9"
          >
            <Link
              to="/notifications"
              aria-label={
                unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"
              }
              title="Notifications"
            >
              <Bell className="size-4" aria-hidden="true" />
              {unreadCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#3D81E3] px-1 text-[10px] font-bold text-white md:-top-0.5 md:-right-0.5"
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </Link>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="flex min-h-[44px] items-center gap-2 px-1.5 text-white hover:bg-white/10 md:min-h-9 md:px-2"
                aria-label="Open account menu"
              >
                <Avatar className="size-8 border border-white/15">
                  <AvatarFallback className="bg-[#3D81E3]/20 text-xs font-semibold text-[#A4F4FD]">
                    {user?.avatarInitials ?? "SH"}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden text-left text-sm font-medium text-white md:inline">
                  {user?.fullName ?? "Account"}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56 border-white/10 bg-[#14161b] text-white"
            >
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none text-white">{user?.fullName}</p>
                  <p className="text-xs leading-none text-white/60">{user?.email}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-white/10" />
              <DropdownMenuItem onSelect={() => navigate("/settings")}>
                <UserIcon className="mr-2 size-4" aria-hidden="true" />
                Profile &amp; Gmail
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate("/settings")}>
                <Settings className="mr-2 size-4" aria-hidden="true" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-white/10" />
              <DropdownMenuItem onSelect={handleLogout} className="text-rose-400">
                <LogOut className="mr-2 size-4" aria-hidden="true" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
