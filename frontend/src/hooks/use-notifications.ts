import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { WS_BASE_URL } from "@/services/api-client";
import * as notificationsService from "@/services/notifications.service";

export const NOTIFICATION_KEYS = {
  all: ["notifications"] as const,
  list: (filter: "all" | "unread" | "read") => ["notifications", "list", filter] as const,
  unreadCount: ["notifications", "unread-count"] as const,
};

export function useNotifications(filter: "all" | "unread" | "read" = "all") {
  return useQuery({
    queryKey: NOTIFICATION_KEYS.list(filter),
    queryFn: () => notificationsService.getNotifications(filter),
  });
}

export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: NOTIFICATION_KEYS.unreadCount,
    queryFn: () => notificationsService.getUnreadNotificationCount(),
  });
}

export function useToggleNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, read }: { id: string; read?: boolean }) =>
      notificationsService.toggleNotificationRead(id, read),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsService.markAllNotificationsRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all });
    },
  });
}

export function useNotificationsWebSocket(enabled: boolean) {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return;
    }

    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const wsUrl = `${WS_BASE_URL}/ws/notifications`;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        setConnected(true);
      };

      socket.onmessage = () => {
        void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all });
        void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        void queryClient.invalidateQueries({ queryKey: ["email-reviews"] });
        void queryClient.invalidateQueries({ queryKey: ["job-openings"] });
        void queryClient.invalidateQueries({ queryKey: ["applications"] });
        void queryClient.invalidateQueries({ queryKey: ["settings"] });
      };

      socket.onclose = () => {
        setConnected(false);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 4000);
        }
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      socket?.close();
      setConnected(false);
    };
  }, [enabled, queryClient]);

  return { connected };
}
