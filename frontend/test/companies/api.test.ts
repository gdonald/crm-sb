import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCompany, deleteCompany, getCompany, listCompanies, updateCompany } from '../../src/companies/api';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function noContent(): Response { return new Response(null, { status: 204 }); }

describe('companies API client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/companies', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('listCompanies omits q when empty and uses default page/size and sort', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } }));
    await listCompanies('');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/companies?page=0&size=20&sort=name%2Casc');
  });

  it('listCompanies includes q, sort column and direction when provided and trims whitespace', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 1, totalElements: 0, totalPages: 0 } }));
    await listCompanies('  acme  ', 1, 5, 'name', 'desc');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/companies?page=1&size=5&sort=name%2Cdesc&q=acme');
  });

  it('getCompany hits the by-id endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 7, name: 'Acme' }));
    const c = await getCompany(7);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/companies/7');
    expect(c.id).toBe(7);
  });

  it('createCompany POSTs the input body', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { id: 1, name: 'Acme' }));
    await createCompany({ name: 'Acme' });
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ name: 'Acme' }));
  });

  it('updateCompany PUTs to the by-id endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 1, name: 'Acme Inc' }));
    await updateCompany(1, { name: 'Acme Inc' });
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/companies/1');
  });

  it('deleteCompany DELETEs and resolves on 204', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await expect(deleteCompany(1)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });
});
