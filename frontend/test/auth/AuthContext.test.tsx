import { act, render, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from '../../src/auth/AuthContext';
import type { Session } from '../../src/auth/session';
import { writeSession } from '../../src/auth/session';

const sample: Session = {
  token: 'abc',
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  userId: 1, tenantId: 1, email: 'fred@aol.com', roles: [],
};

describe('AuthContext', () => {
  beforeEach(() => localStorage.clear());

  it('hydrates from localStorage on mount', () => {
    writeSession(sample);
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.session?.email).toBe('fred@aol.com');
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

  it('isAdmin is true when the session has the Admin role', () => {
    writeSession({ ...sample, roles: ['Admin'] });
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    expect(result.current.isAdmin).toBe(true);
  });

  it('isAdmin is false when the session lacks the Admin role', () => {
    writeSession(sample);
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    expect(result.current.isAdmin).toBe(false);
  });
});
