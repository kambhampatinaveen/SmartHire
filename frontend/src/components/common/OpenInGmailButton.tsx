import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildGmailMessageUrl } from "@/lib/gmail";
import { cn } from "@/lib/utils";

interface OpenInGmailButtonProps {
  rfc822MessageId?: string | null;
  threadId?: string | null;
  threadVerified?: boolean | null;
  connectedEmail?: string | null;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function OpenInGmailButton({
  rfc822MessageId,
  threadId,
  threadVerified,
  connectedEmail,
  label = "Open in Gmail",
  compact = false,
  className,
}: OpenInGmailButtonProps) {
  const url = buildGmailMessageUrl({
    rfc822MessageId,
    threadId,
    threadVerified,
    connectedEmail,
  });
  if (!url) return null;

  return (
    <Button
      asChild
      variant="outline"
      size="sm"
      className={cn(
        "border-white/15 bg-white/[0.03] text-[#A4F4FD] hover:border-[#00d2ff]/40 hover:bg-[#00d2ff]/10 hover:text-white",
        compact && "h-8 px-2.5 text-xs",
        className,
      )}
    >
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        title={label}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <Mail className={cn("size-3.5", !compact && "mr-1.5")} aria-hidden="true" />
        <span>{compact ? "Gmail" : label}</span>
      </a>
    </Button>
  );
}
