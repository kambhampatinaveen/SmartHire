import type { ApplicationStatus, EmailDetection } from "@/types";
import { apiRequest } from "./api-client";

export async function getEmailDetections(): Promise<EmailDetection[]> {
  return apiRequest<EmailDetection[]>("/email-detections");
}

export async function confirmEmailDetection(id: string): Promise<EmailDetection> {
  return apiRequest<EmailDetection>(`/email-detections/${id}/confirm`, {
    method: "POST",
  });
}

export async function editEmailDetection(
  id: string,
  updates: {
    company: string;
    role: string;
    detectedStatus: ApplicationStatus;
    extractedInterviewAt?: string;
    aiSummary: string;
  },
): Promise<EmailDetection> {
  return apiRequest<EmailDetection>(`/email-detections/${id}`, {
    method: "PATCH",
    body: updates,
  });
}

export async function rejectEmailDetection(id: string): Promise<EmailDetection> {
  return apiRequest<EmailDetection>(`/email-detections/${id}/reject`, {
    method: "POST",
  });
}
