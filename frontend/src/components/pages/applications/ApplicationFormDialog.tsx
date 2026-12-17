import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { applicationSchema, type ApplicationFormValues } from "@/schemas/application";
import { APPLICATION_STATUSES, type Application } from "@/types";

interface ApplicationFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  application?: Application | null;
  isSubmitting?: boolean;
  onSubmit: (values: ApplicationFormValues) => Promise<void>;
}

const DEFAULT_VALUES: ApplicationFormValues = {
  company: "",
  role: "",
  location: "",
  workMode: "Hybrid",
  status: "Applied",
  appliedDate: new Date().toISOString().slice(0, 10),
  salaryRange: "",
  jobUrl: "",
  recruiterName: "",
  recruiterEmail: "",
  notes: "",
};

export function ApplicationFormDialog({
  open,
  onOpenChange,
  application,
  isSubmitting = false,
  onSubmit,
}: ApplicationFormDialogProps) {
  const isEditing = Boolean(application);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (open) {
      if (application) {
        reset({
          company: application.company,
          role: application.role,
          location: application.location,
          workMode: application.workMode,
          status: application.status,
          appliedDate: application.appliedDate,
          salaryRange: application.salaryRange ?? "",
          jobUrl: application.jobUrl ?? "",
          recruiterName: application.recruiterName ?? "",
          recruiterEmail: application.recruiterEmail ?? "",
          notes: application.notes ?? "",
        });
      } else {
        reset({
          ...DEFAULT_VALUES,
          appliedDate: new Date().toISOString().slice(0, 10),
        });
      }
    }
  }, [open, application, reset]);

  const submitHandler = async (values: ApplicationFormValues) => {
    await onSubmit(values);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit application" : "Add job application"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update role details, current status, or recruiter information."
              : "Track a new role you applied to or plan to follow up on."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(submitHandler)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="app-company">Company *</Label>
              <Input
                id="app-company"
                placeholder="e.g. Stripe"
                aria-invalid={Boolean(errors.company)}
                {...register("company")}
              />
              {errors.company ? (
                <p className="text-xs font-medium text-destructive">{errors.company.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="app-role">Role *</Label>
              <Input
                id="app-role"
                placeholder="e.g. Frontend Engineer Intern"
                aria-invalid={Boolean(errors.role)}
                {...register("role")}
              />
              {errors.role ? (
                <p className="text-xs font-medium text-destructive">{errors.role.message}</p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="app-location">Location *</Label>
              <Input
                id="app-location"
                placeholder="San Francisco, CA"
                aria-invalid={Boolean(errors.location)}
                {...register("location")}
              />
              {errors.location ? (
                <p className="text-xs font-medium text-destructive">{errors.location.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="app-work-mode">Work mode</Label>
              <Controller
                name="workMode"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="app-work-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Remote">Remote</SelectItem>
                      <SelectItem value="Hybrid">Hybrid</SelectItem>
                      <SelectItem value="On-site">On-site</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="app-status">Status</Label>
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="app-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {APPLICATION_STATUSES.map((st) => (
                        <SelectItem key={st} value={st}>
                          {st}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="app-date">Applied date *</Label>
              <Input
                id="app-date"
                type="date"
                aria-invalid={Boolean(errors.appliedDate)}
                {...register("appliedDate")}
              />
              {errors.appliedDate ? (
                <p className="text-xs font-medium text-destructive">
                  {errors.appliedDate.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="app-salary">Compensation / Salary</Label>
              <Input
                id="app-salary"
                placeholder="e.g. $55/hr or $145k"
                {...register("salaryRange")}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="app-url">Job posting URL</Label>
            <Input
              id="app-url"
              type="url"
              placeholder="https://company.com/careers/role"
              aria-invalid={Boolean(errors.jobUrl)}
              {...register("jobUrl")}
            />
            {errors.jobUrl ? (
              <p className="text-xs font-medium text-destructive">{errors.jobUrl.message}</p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="app-recruiter-name">Recruiter name</Label>
              <Input
                id="app-recruiter-name"
                placeholder="Optional"
                {...register("recruiterName")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-recruiter-email">Recruiter email</Label>
              <Input
                id="app-recruiter-email"
                type="email"
                placeholder="recruiter@company.com"
                aria-invalid={Boolean(errors.recruiterEmail)}
                {...register("recruiterEmail")}
              />
              {errors.recruiterEmail ? (
                <p className="text-xs font-medium text-destructive">
                  {errors.recruiterEmail.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="app-notes">Notes</Label>
            <Textarea
              id="app-notes"
              rows={3}
              placeholder="Interview prep topics, referral details, or next follow-up..."
              {...register("notes")}
            />
            {errors.notes ? (
              <p className="text-xs font-medium text-destructive">{errors.notes.message}</p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : isEditing ? (
                "Save changes"
              ) : (
                "Add application"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
