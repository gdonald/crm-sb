import { act, render, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import type { Session } from './session';
import { writeSession } from './session';

const sample: Session = {
  token: 'abc',
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  userId: 1, tenantId: 1, tenantSlug: 'demo', email: 'demo@demo.test', role: 'OWNER',
};

describe('AuthContext', () => {
  beforeEach(() => localStorage.clear());

  it('hydrates from localStorage on mount', () => {
    writeSession(sample);
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.session?.email).toBe('demo@demo.test');
  });

  it('starts unauthenticated when no session is stored', () => {
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.session).toBeNull();
  });

  it('setSession persists and updates state', () => {
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    act(() => result.current.setSession(sample));
    expect(result.current.isAuthenticated).toBe(true);
    expect(localStorage.getItem('crm.session')).toContain('"token":"abc"');
  });

  it('logout clears state and storage', () => {
    writeSession(sample);
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    act(() => result.current.logout());
    expect(result.current.isAuthenticated).toBe(false);
    expect(localStorage.getItem('crm.session')).toBeNull();
  });

  it('throws when useAuth is called outside the provider', () => {
    const Probe = () => { useAuth(); return null; };
    expect(() => render(<Probe />)).toThrow(/AuthProvider/);
  });
});
