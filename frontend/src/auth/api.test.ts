import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, signup } from './api';

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('auth API client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/login', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('signup POSTs to /api/v1/auth/signup and returns the session', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { token: 't', email: 'a@b.test' }));
    const session = await signup({ tenantName: 'Acme', email: 'a@b.test', password: 'hunter2hunter2' });

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/signup', expect.objectContaining({ method: 'POST' }));
    expect(session.email).toBe('a@b.test');
  });

  it('login POSTs to /api/v1/auth/login and returns the session', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { token: 't', email: 'a@b.test' }));
    const session = await login({ tenantSlug: 'acme', email: 'a@b.test', password: 'hunter2hunter2' });

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/login', expect.objectContaining({ method: 'POST' }));
    expect(session.token).toBe('t');
  });
});
