import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../../src/api/client';
import { writeSession } from '../../src/auth/session';

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...(extraHeaders ?? {}) },
  });
}

function noContentResponse(): Response {
  return new Response(null, { status: 204 });
}

function plainResponse(status: number, body: string): Response {
  return new Response(body, { status });
}

describe('api client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/companies', href: '' });
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('parses JSON on a 200 response', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true }));
    const result = await api<{ ok: boolean }>('/api/v1/anything');
    expect(result).toEqual({ ok: true });
  });

  it('returns undefined on a 204 No Content response', async () => {
    fetchMock.mockResolvedValueOnce(noContentResponse());
    const result = await api<void>('/api/v1/anything', { method: 'DELETE' });
    expect(result).toBeUndefined();
  });

  it('attaches a Bearer Authorization header when a session is stored', async () => {
    writeSession({
      token: 'tok',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      userId: 1, tenantId: 1,
      email: 'fred@aol.com',
      roles: [],
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));
    await api('/api/v1/anything');
    const headers = fetchMock.mock.calls[0][1].headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer tok');
  });

  it('omits the Authorization header when no session exists', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));
    await api('/api/v1/anything');
    const headers = fetchMock.mock.calls[0][1].headers as Headers;
    expect(headers.get('Authorization')).toBeNull();
  });

  it('sets Content-Type to application/json when a body is provided', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));
    await api('/api/v1/anything', { method: 'POST', body: JSON.stringify({ a: 1 }) });
    const headers = fetchMock.mock.calls[0][1].headers as Headers;
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('throws ApiError with the parsed message on a 4xx JSON response', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { message: 'name is blank' }));
    await expect(api('/api/v1/anything')).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'name is blank',
    });
  });

  it('falls back to body.error when message is absent', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(403, { error: 'forbidden' }));
    const err = (await api('/api/v1/anything').catch((e) => e)) as ApiError;
    expect(err.message).toBe('forbidden');
  });

  it('falls back to the raw text when neither message nor error is present', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(418, { other: 'teapot' }));
    const err = (await api('/api/v1/anything').catch((e) => e)) as ApiError;
    expect(err.message).toBe('{"other":"teapot"}');
  });

  it('falls back to statusText when reading the response body throws', async () => {
    const broken = new Response(null, { status: 503, statusText: 'Service Unavailable' });
    Object.defineProperty(broken, 'text', { value: () => Promise.reject(new Error('stream error')) });
    fetchMock.mockResolvedValueOnce(broken);
    const err = (await api('/api/v1/anything').catch((e) => e)) as ApiError;
    expect(err.status).toBe(503);
    expect(err.message).toBe('Service Unavailable');
  });

  it('throws ApiError with the response text when body is not JSON', async () => {
    fetchMock.mockResolvedValueOnce(plainResponse(500, 'kaboom'));
    const err = (await api('/api/v1/anything').catch((e) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(500);
    expect(err.message).toBe('kaboom');
  });

  it('does not redirect on 401 when already on /login', async () => {
    vi.stubGlobal('location', { ...window.location, pathname: '/login', href: 'kept' });
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { message: 'expired' }));
    await expect(api('/api/v1/me')).rejects.toBeInstanceOf(ApiError);
    expect(window.location.href).toBe('kept');
  });

  it('does not redirect on 401 when already on /signup', async () => {
    vi.stubGlobal('location', { ...window.location, pathname: '/signup', href: 'kept-signup' });
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { message: 'expired' }));
    await expect(api('/api/v1/auth/signup', { method: 'POST', body: '{}' })).rejects.toBeInstanceOf(ApiError);
    expect(window.location.href).toBe('kept-signup');
  });

  it('clears the session and throws on 401', async () => {
    writeSession({
      token: 'tok',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      userId: 1, tenantId: 1,
      email: 'fred@aol.com',
      roles: [],
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { message: 'expired' }));

    await expect(api('/api/v1/me')).rejects.toBeInstanceOf(ApiError);
    expect(localStorage.getItem('crm.session')).toBeNull();
  });

  it('updates the stored session when X-Refreshed-Token headers are present', async () => {
    writeSession({
      token: 'old',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      userId: 1, tenantId: 1,
      email: 'fred@aol.com',
      roles: [],
    });
    const newExp = new Date(Date.now() + 600_000).toISOString();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true }, {
      'X-Refreshed-Token': 'new-token',
      'X-Refreshed-Expires-At': newExp,
    }));

    await api('/api/v1/me');

    const stored = JSON.parse(localStorage.getItem('crm.session') ?? '{}');
    expect(stored.token).toBe('new-token');
    expect(stored.expiresAt).toBe(newExp);
    expect(stored.email).toBe('fred@aol.com');
  });

  it('ignores partial refresh headers', async () => {
    writeSession({
      token: 'old',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      userId: 1, tenantId: 1,
      email: 'fred@aol.com',
      roles: [],
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true }, {
      'X-Refreshed-Token': 'new-token',
    }));

    await api('/api/v1/me');

    const stored = JSON.parse(localStorage.getItem('crm.session') ?? '{}');
    expect(stored.token).toBe('old');
  });
});
