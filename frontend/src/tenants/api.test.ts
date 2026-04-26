import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTenant, deleteTenant, getTenant, listTenants, updateTenant } from './api';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function noContent(): Response { return new Response(null, { status: 204 }); }

describe('tenants API client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/tenants', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('listTenants omits q when empty and uses default page/size', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } }));
    await listTenants('');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/tenants?page=0&size=20');
  });

  it('listTenants includes q when provided and trims whitespace', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 1, totalElements: 0, totalPages: 0 } }));
    await listTenants('  acme  ', 1, 5);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/tenants?page=1&size=5&q=acme');
  });

  it('getTenant hits the by-id endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 7, name: 'Acme' }));
    const t = await getTenant(7);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/tenants/7');
    expect(t.id).toBe(7);
  });

  it('createTenant POSTs the input body', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { id: 1, name: 'Acme' }));
    await createTenant({ name: 'Acme' });
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ name: 'Acme' }));
  });

  it('updateTenant PUTs to the by-id endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 1, name: 'Acme Inc' }));
    await updateTenant(1, { name: 'Acme Inc' });
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/tenants/1');
  });

  it('deleteTenant DELETEs and resolves on 204', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await expect(deleteTenant(1)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });
});
