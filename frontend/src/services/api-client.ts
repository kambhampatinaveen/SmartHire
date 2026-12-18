const DEFAULT_API_BASE = "http://localhost:8000/api/v1";
const DEFAULT_WS_BASE = "ws://localhost:8000/api/v1";

function resolveWsBaseUrl(rawWsBase?: string): string {
  const cleaned = rawWsBase?.trim().replace(/\/+$/, "");
  if (!cleaned) return DEFAULT_WS_BASE;
  if (cleaned.startsWith("/")) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}${cleaned}`;
  }
  return cleaned;
}

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ||
  DEFAULT_API_BASE;

export const API_ROOT_URL = API_BASE_URL.replace(/\/api\/v1$/, "/api");

export const WS_BASE_URL = resolveWsBaseUrl(
  import.meta.env.VITE_WS_BASE_URL as string | undefined,
);

export const AUTH_EXPIRED_EVENT = "smarthire:auth-expired";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  skipAuthRedirect?: boolean;
  useApiRoot?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { body, headers, skipAuthRedirect = false, useApiRoot = false, ...rest } = options;

  const requestHeaders: Record<string, string> = {
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(headers as Record<string, string> | undefined),
  };

  const baseUrl = useApiRoot ? API_ROOT_URL : API_BASE_URL;
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...rest,
      credentials: "include",
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      "Unable to reach SmartHire server. Verify the backend is running.",
      0,
    );
  }

  if (response.status === 401) {
    if (!skipAuthRedirect) {
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    }
    let detail = "Session expired. Please sign in again.";
    try {
      const data = (await response.json()) as { detail?: string };
      if (data?.detail) detail = data.detail;
    } catch {
      // keep default message
    }
    throw new ApiError(detail, 401);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as { detail?: string | Array<{ msg?: string }> };
      if (typeof data?.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
        message = data.detail[0].msg;
      }
    } catch {
      // keep default message
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
