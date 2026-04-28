import { beforeEach, describe, expect, it } from 'vitest';
import { clearSession, readSession, refreshSessionToken, writeSession } from '../../src/auth/session';
import type { Session } from '../../src/auth/session';

const sample: Session = {
  token: 'abc',
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  userId: 1,
  tenantId: 1,
  email: 'fred@aol.com',
  roles: [],
};

describe('session storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns null when no session is stored', () => {
    expect(readSession()).toBeNull();
  });

  it('round-trips a written session', () => {
    writeSession(sample);
    expect(readSession()).toEqual(sample);
  });

  it('returns null and removes storage when the session is expired', () => {
    const expired: Session = { ...sample, expiresAt: new Date(Date.now() - 1000).toISOString() };
    writeSession(expired);

    expect(readSession()).toBeNull();
    expect(localStorage.getItem('crm.session')).toBeNull();
  });

  it('returns null when storage holds invalid JSON', () => {
    localStorage.setItem('crm.session', 'not json');
    expect(readSession()).toBeNull();
  });

  it('clearSession removes the entry', () => {
    writeSession(sample);
    clearSession();
    expect(localStorage.getItem('crm.session')).toBeNull();
  });

  it('defaults roles to an empty array when missing on a stored session', () => {
    const legacy = { ...sample } as Partial<Session>;
    delete (legacy as { roles?: unknown }).roles;
    localStorage.setItem('crm.session', JSON.stringify(legacy));
    expect(readSession()?.roles).toEqual([]);
  });

  it('refreshSessionToken updates only token and expiresAt', () => {
    writeSession(sample);
    const newExpiresAt = new Date(Date.now() + 120_000).toISOString();
    refreshSessionToken('fresh-token', newExpiresAt);

    const after = readSession();
    expect(after?.token).toBe('fresh-token');
    expect(after?.expiresAt).toBe(newExpiresAt);
    expect(after?.userId).toBe(sample.userId);
    expect(after?.email).toBe(sample.email);
    expect(after?.roles).toEqual(sample.roles);
  });

  it('refreshSessionToken is a no-op when no session is stored', () => {
    refreshSessionToken('fresh-token', new Date(Date.now() + 120_000).toISOString());
    expect(localStorage.getItem('crm.session')).toBeNull();
  });
});
