import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTenant, deleteTenant, listTenants, updateTenant } from '../../../src/admin/tenants/api';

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

  it('listTenants omits q when empty and uses default page/size with asc sort', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } }));
    await listTenants('');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/tenants?page=0&size=20&sort=name%2Casc');
  });

  it('listTenants includes q when provided and trims whitespace', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 1, totalElements: 0, totalPages: 0 } }));
    await listTenants('  acme  ', 1, 5);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/tenants?page=1&size=5&sort=name%2Casc&q=acme');
  });

  it('listTenants honors a desc sort direction on the name column', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } }));
    await listTenants('', 0, 20, 'name', 'desc');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/tenants?page=0&size=20&sort=name%2Cdesc');
  });

  it('listTenants honors sorting by userCount', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } }));
    await listTenants('', 0, 20, 'userCount', 'desc');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/tenants?page=0&size=20&sort=userCount%2Cdesc');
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
