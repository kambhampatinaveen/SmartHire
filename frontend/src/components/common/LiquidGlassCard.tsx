import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface LiquidGlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function LiquidGlassCard({
  children,
  className,
  ...props
}: LiquidGlassCardProps) {
  return (
    <div
      className={cn("liquid-glass rounded-2xl text-white", className)}
      {...props}
    >
      {children}
    </div>
  );
}
