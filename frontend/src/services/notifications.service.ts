import type { NotificationItem } from "@/types";
import { apiRequest } from "./api-client";

export async function getNotifications(
  filter: "all" | "unread" | "read" = "all",
): Promise<NotificationItem[]> {
  return apiRequest<NotificationItem[]>(`/notifications?filter=${filter}`);
}

export async function getUnreadNotificationCount(): Promise<number> {
  const res = await apiRequest<{ count: number }>("/notifications/unread-count");
  return res.count;
}

export async function toggleNotificationRead(
  id: string,
  read?: boolean,
): Promise<NotificationItem> {
  return apiRequest<NotificationItem>(`/notifications/${id}`, {
    method: "PATCH",
    body: { read },
  });
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiRequest<void>("/notifications/mark-all-read", {
    method: "POST",
  });
}
