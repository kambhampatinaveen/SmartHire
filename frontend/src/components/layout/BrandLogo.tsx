import { BriefcaseBusiness } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  to?: string;
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ to = "/", compact = false, className }: BrandLogoProps) {
  return (
    <Link
      to={to}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-lg font-bold tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3D81E3]",
        className,
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#3D81E3] text-white shadow-[0_0_20px_rgba(61,129,227,0.45)]">
        <BriefcaseBusiness className="size-4" aria-hidden="true" />
      </span>
      {!compact ? (
        <span className="text-lg font-semibold tracking-tight text-white">
          Smart<span className="text-[#00d2ff]">Hire</span>
        </span>
      ) : null}
    </Link>
  );
}
