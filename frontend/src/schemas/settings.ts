import { z } from "zod";

export const settingsProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters"),
  email: z.string().trim().email("Enter a valid email address"),
  universityOrTitle: z.string().trim().min(1, "University or current title is required"),
  targetRole: z.string().trim().min(1, "Target role is required"),
  location: z.string().trim().min(1, "Location is required"),
});

export type SettingsProfileFormValues = z.infer<typeof settingsProfileSchema>;
