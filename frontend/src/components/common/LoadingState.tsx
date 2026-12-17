import { Skeleton } from "@/components/ui/skeleton";

interface LoadingStateProps {
  variant?: "cards" | "table" | "detail";
  rows?: number;
  label?: string;
}

export function LoadingState({
  variant = "cards",
  rows = 5,
  label = "Loading content...",
}: LoadingStateProps) {
  if (variant === "table") {
    return (
      <div
        className="liquid-glass space-y-3 rounded-2xl p-4"
        role="status"
        aria-label={label}
      >
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-9 w-64 bg-white/10" />
          <Skeleton className="h-9 w-32 bg-white/10" />
        </div>
        <div className="space-y-2 pt-2">
          {Array.from({ length: rows }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full bg-white/10" />
          ))}
        </div>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  if (variant === "detail") {
    return (
      <div className="space-y-6" role="status" aria-label={label}>
        <div className="space-y-2">
          <Skeleton className="h-8 w-72 bg-white/10" />
          <Skeleton className="h-4 w-48 bg-white/10" />
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-64 bg-white/10 lg:col-span-2" />
          <Skeleton className="h-64 bg-white/10" />
        </div>
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      role="status"
      aria-label={label}
    >
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-32 w-full rounded-2xl bg-white/10" />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
