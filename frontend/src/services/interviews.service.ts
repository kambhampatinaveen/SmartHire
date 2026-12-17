import type { Interview } from "@/types";
import { apiRequest } from "./api-client";

export async function getInterviews(): Promise<{
  upcoming: Interview[];
  past: Interview[];
}> {
  return apiRequest<{ upcoming: Interview[]; past: Interview[] }>("/interviews");
}

export async function createInterview(input: {
  applicationId: string;
  round: string;
  scheduledAt: string;
  durationMinutes?: number;
  format?: "Video Call" | "Phone Screen" | "On-site";
  meetingLink?: string;
  interviewer?: string;
  locationOrPlatform?: string;
  notes?: string;
}): Promise<Interview> {
  return apiRequest<Interview>("/interviews", {
    method: "POST",
    body: input,
  });
}

export async function markInterviewCompleted(id: string): Promise<Interview> {
  return apiRequest<Interview>(`/interviews/${id}`, {
    method: "PATCH",
    body: { status: "completed" },
  });
}

export async function getInterviewCalendarUrl(id: string): Promise<string> {
  const res = await apiRequest<{ calendarUrl: string }>(`/interviews/${id}/calendar-url`);
  return res.calendarUrl;
}
