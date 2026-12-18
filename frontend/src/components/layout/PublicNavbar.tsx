import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { BrandLogo } from "./BrandLogo";

interface PublicNavbarProps {
  showLandingLinks?: boolean;
}

const LANDING_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#privacy", label: "Privacy" },
] as const;

export function PublicNavbar({ showLandingLinks = false }: PublicNavbarProps) {
  const { isAuthenticated } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0c0c0c]/75 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <BrandLogo to="/" />

        {showLandingLinks ? (
          <nav
            className="hidden items-center gap-7 text-sm font-medium text-white/70 md:flex"
            aria-label="Landing sections"
          >
            {LANDING_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="transition-colors hover:text-[#A4F4FD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D81E3]"
              >
                {link.label}
              </a>
            ))}
          </nav>
        ) : null}

        <div className="hidden items-center gap-2.5 md:flex">
          {isAuthenticated ? (
            <Button
              asChild
              size="sm"
              className="bg-[#3D81E3] text-white hover:bg-[#3D81E3]/90"
            >
              <Link to="/dashboard">Open Dashboard</Link>
            </Button>
          ) : (
            <>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="text-white/80 hover:bg-white/5 hover:text-white"
              >
                <Link to="/login">Login</Link>
              </Button>
              <Button
                asChild
                size="sm"
                className="bg-[#3D81E3] text-white shadow-[0_0_24px_rgba(61,129,227,0.35)] hover:bg-[#3D81E3]/90"
              >
                <Link to="/register">Get started</Link>
              </Button>
            </>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="min-h-[44px] min-w-[44px] text-white hover:bg-white/10 md:hidden"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? (
            <X className="size-5" aria-hidden="true" />
          ) : (
            <Menu className="size-5" aria-hidden="true" />
          )}
        </Button>
      </div>

      {mobileOpen ? (
        <div className="border-t border-white/10 bg-[#0c0c0c]/95 px-4 py-4 backdrop-blur-md md:hidden">
          <div className="flex flex-col gap-3">
            {showLandingLinks
              ? LANDING_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-2 py-1.5 text-sm font-medium text-white/80 hover:bg-white/5 hover:text-white"
                  >
                    {link.label}
                  </a>
                ))
              : null}
            <div className="flex flex-col gap-2 pt-2">
              {isAuthenticated ? (
                <Button asChild className="w-full bg-[#3D81E3] text-white">
                  <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                    Open Dashboard
                  </Link>
                </Button>
              ) : (
                <>
                  <Button
                    asChild
                    variant="outline"
                    className="w-full border-white/10 bg-white/5 text-white hover:bg-white/10"
                  >
                    <Link to="/login" onClick={() => setMobileOpen(false)}>
                      Login
                    </Link>
                  </Button>
                  <Button asChild className="w-full bg-[#3D81E3] text-white">
                    <Link to="/register" onClick={() => setMobileOpen(false)}>
                      Get started
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
