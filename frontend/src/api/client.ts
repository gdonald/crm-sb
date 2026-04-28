import { readSession, clearSession, refreshSessionToken } from '../auth/session';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const session = readSession();
  const headers = new Headers(init?.headers);
  if (session?.token) headers.set('Authorization', `Bearer ${session.token}`);
  if (init?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const res = await fetch(path, { ...init, headers });

  if (res.status === 401) {
    clearSession();
    if (window.location.pathname !== '/login' && window.location.pathname !== '/signup') {
      window.location.href = '/login';
    }
    throw new ApiError(401, 'unauthenticated');
  }

  const refreshedToken = res.headers.get('X-Refreshed-Token');
  const refreshedExpiresAt = res.headers.get('X-Refreshed-Expires-At');
  if (refreshedToken && refreshedExpiresAt) {
    refreshSessionToken(refreshedToken, refreshedExpiresAt);
  }

  if (!res.ok) {
    let detail = res.statusText;
    const text = await res.text().catch(() => '');
    if (text) {
      try {
        const body = JSON.parse(text);
        detail = body?.message ?? body?.error ?? text;
      } catch {
        detail = text;
      }
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export interface PagedModel<T> {
  content: T[];
  page: { size: number; number: number; totalElements: number; totalPages: number };
}
