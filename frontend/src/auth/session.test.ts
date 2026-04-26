import { beforeEach, describe, expect, it } from 'vitest';
import { clearSession, readSession, writeSession } from './session';
import type { Session } from './session';

const sample: Session = {
  token: 'abc',
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  userId: 1,
  tenantId: 1,
  tenantSlug: 'demo',
  email: 'demo@demo.test',
  role: 'OWNER',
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
});
