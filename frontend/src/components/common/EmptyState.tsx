import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "liquid-glass flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center",
        className,
      )}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-full border border-white/10 bg-[#3D81E3]/15 text-[#A4F4FD]">
        <Icon className="size-6" aria-hidden="true" />
      </div>
      <h2 className="text-base font-semibold text-white">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-white/60">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
