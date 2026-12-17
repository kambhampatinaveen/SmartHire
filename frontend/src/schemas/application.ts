import { z } from "zod";
import { APPLICATION_STATUSES } from "@/types";

export const applicationSchema = z.object({
  company: z.string().trim().min(1, "Company name is required").max(80, "Keep under 80 characters"),
  role: z.string().trim().min(1, "Role title is required").max(120, "Keep under 120 characters"),
  location: z.string().trim().min(1, "Location is required"),
  workMode: z.enum(["Remote", "Hybrid", "On-site"]),
  status: z.enum(APPLICATION_STATUSES),
  appliedDate: z.string().min(1, "Applied date is required"),
  salaryRange: z.string().trim().optional(),
  jobUrl: z
    .string()
    .trim()
    .refine((val) => !val || /^https?:\/\/.+/.test(val), {
      message: "Enter a valid URL starting with http:// or https://",
    })
    .optional(),
  recruiterName: z.string().trim().optional(),
  recruiterEmail: z
    .string()
    .trim()
    .refine((val) => !val || z.string().email().safeParse(val).success, {
      message: "Enter a valid recruiter email",
    })
    .optional(),
  notes: z.string().max(2000, "Notes cannot exceed 2000 characters").optional(),
});

export type ApplicationFormValues = z.infer<typeof applicationSchema>;
