import { Hammer } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";

interface StepPlaceholderProps {
  title: string;
  description: string;
  stepLabel: string;
}

export function StepPlaceholder({ title, description, stepLabel }: StepPlaceholderProps) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={Hammer}
        title={`${title} — Scheduled for ${stepLabel}`}
        description="Layout and navigation are wired up. This page will be implemented in its dedicated build step."
      />
    </div>
  );
}
