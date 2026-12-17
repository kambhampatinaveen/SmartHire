import type { AuthSession, LoginInput, RegisterInput, User } from "@/types";
import { API_BASE_URL, apiRequest } from "./api-client";

export async function getCurrentSession(): Promise<AuthSession | null> {
  try {
    const user = await apiRequest<User>("/auth/me", { skipAuthRedirect: true });
    return { user };
  } catch {
    return null;
  }
}

export async function login(input: LoginInput): Promise<AuthSession> {
  return apiRequest<AuthSession>("/auth/login", {
    method: "POST",
    body: input,
    skipAuthRedirect: true,
  });
}

export async function register(input: RegisterInput): Promise<AuthSession> {
  return apiRequest<AuthSession>("/auth/register", {
    method: "POST",
    body: input,
    skipAuthRedirect: true,
  });
}

export async function logout(): Promise<void> {
  await apiRequest<void>("/auth/logout", {
    method: "POST",
    skipAuthRedirect: true,
  });
}

export function getGoogleLoginUrl(): string {
  return `${API_BASE_URL}/auth/google/login`;
}
