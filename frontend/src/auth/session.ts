export interface Session {
  token: string;
  expiresAt: string;
  userId: number;
  tenantId: number;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
}

const KEY = 'crm.session';

export function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Session;
    if (Date.parse(session.expiresAt) <= Date.now()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return { ...session, roles: session.roles ?? [] };
  } catch {
    return null;
  }
}

export function writeSession(session: Session): void {
  localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(KEY);
}

export function refreshSessionToken(token: string, expiresAt: string): void {
  const current = readSession();
  if (!current) return;
  writeSession({ ...current, token, expiresAt });
}
