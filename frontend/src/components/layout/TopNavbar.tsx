import { useState, type FormEvent } from "react";
import { Bell, LogOut, Menu, Search, Settings, User as UserIcon } from "lucide-react";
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

interface TopNavbarProps {
  unreadCount: number;
  onOpenMobileMenu: () => void;
}

export function TopNavbar({ unreadCount, onOpenMobileMenu }: TopNavbarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [globalQuery, setGlobalQuery] = useState("");

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = globalQuery.trim();
    navigate(trimmed ? `/applications?q=${encodeURIComponent(trimmed)}` : "/applications");
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/10 bg-[#0c0c0c]/85 px-4 backdrop-blur-md sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 text-white/80 hover:bg-white/10 hover:text-white lg:hidden"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu className="size-5" aria-hidden="true" />
        </Button>

        <form onSubmit={handleSearchSubmit} className="relative w-full max-w-sm">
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

      <div className="flex items-center gap-2">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="relative text-white/80 hover:bg-white/10 hover:text-white"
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
                className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#3D81E3] px-1 text-[10px] font-bold text-white"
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
              className="flex items-center gap-2 px-2 text-white hover:bg-white/10"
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
    </header>
  );
}
