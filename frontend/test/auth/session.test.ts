import { beforeEach, describe, expect, it } from 'vitest';
import { clearSession, readSession, writeSession } from '../../src/auth/session';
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
});
