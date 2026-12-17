import { z } from "zod";
import { APPLICATION_STATUSES } from "@/types";

export const editDetectionSchema = z.object({
  company: z.string().trim().min(1, "Company name is required"),
  role: z.string().trim().min(1, "Role title is required"),
  detectedStatus: z.enum(APPLICATION_STATUSES),
  extractedInterviewAt: z.string().optional(),
  aiSummary: z.string().trim().min(1, "Summary is required"),
});

export type EditDetectionFormValues = z.infer<typeof editDetectionSchema>;
