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
import { editDetectionSchema, type EditDetectionFormValues } from "@/schemas/email-review";
import { APPLICATION_STATUSES, type EmailDetection } from "@/types";

interface EditDetectionDialogProps {
  detection: EmailDetection | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSubmitting?: boolean;
  onSubmit: (values: EditDetectionFormValues) => Promise<void>;
}

export function EditDetectionDialog({
  detection,
  open,
  onOpenChange,
  isSubmitting = false,
  onSubmit,
}: EditDetectionDialogProps) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EditDetectionFormValues>({
    resolver: zodResolver(editDetectionSchema),
    defaultValues: {
      company: "",
      role: "",
      detectedStatus: "Applied",
      extractedInterviewAt: "",
      aiSummary: "",
    },
  });

  useEffect(() => {
    if (open && detection) {
      reset({
        company: detection.company,
        role: detection.role,
        detectedStatus: detection.detectedStatus,
        extractedInterviewAt: detection.extractedInterviewAt
          ? detection.extractedInterviewAt.slice(0, 16)
          : "",
        aiSummary: detection.aiSummary,
      });
    }
  }, [open, detection, reset]);

  const submitHandler = async (values: EditDetectionFormValues) => {
    await onSubmit({
      ...values,
      extractedInterviewAt: values.extractedInterviewAt
        ? new Date(values.extractedInterviewAt).toISOString()
        : undefined,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit AI-detected update</DialogTitle>
          <DialogDescription>
            Adjust extracted details before applying them to your application tracker.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(submitHandler)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ed-company">Company</Label>
              <Input id="ed-company" {...register("company")} />
              {errors.company ? (
                <p className="text-xs font-medium text-destructive">{errors.company.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ed-role">Role</Label>
              <Input id="ed-role" {...register("role")} />
              {errors.role ? (
                <p className="text-xs font-medium text-destructive">{errors.role.message}</p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ed-status">Detected status</Label>
              <Controller
                name="detectedStatus"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="ed-status">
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

            <div className="space-y-1.5">
              <Label htmlFor="ed-interview">Interview date/time (optional)</Label>
              <Input
                id="ed-interview"
                type="datetime-local"
                {...register("extractedInterviewAt")}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ed-summary">Update summary</Label>
            <Textarea id="ed-summary" rows={3} {...register("aiSummary")} />
            {errors.aiSummary ? (
              <p className="text-xs font-medium text-destructive">{errors.aiSummary.message}</p>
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
                  Applying...
                </>
              ) : (
                "Save & confirm"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
