import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createContact,
  deleteContact,
  getContact,
  listContacts,
  listContactsForCompany,
  updateContact,
} from '../../src/contacts/api';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function noContent(): Response { return new Response(null, { status: 204 }); }

describe('contacts API client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/contacts', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('listContacts uses defaults and omits filters when empty', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } }));
    await listContacts({});
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/contacts?page=0&size=20&sort=firstName%2Casc');
  });

  it('listContacts includes q, companyId, and sort by company name when provided', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } }));
    await listContacts({ q: 'ada', companyId: 5, page: 2, size: 10, sortColumn: 'company.name', sortDir: 'desc' });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/contacts?page=2&size=10&sort=company.name%2Cdesc&q=ada&companyId=5');
  });

  it('listContactsForCompany hits the company-scoped path', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { content: [], page: { size: 50, number: 0, totalElements: 0, totalPages: 0 } }));
    await listContactsForCompany(7);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/companies/7/contacts?page=0&size=50');
  });

  it('getContact hits the contact-by-id endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 3, companyId: 1, firstName: 'Ada' }));
    await getContact(3);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/contacts/3');
  });

  it('createContact POSTs to the company-scoped endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { id: 1, companyId: 7, firstName: 'Ada' }));
    await createContact(7, { firstName: 'Ada' });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/companies/7/contacts');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  });

  it('updateContact PUTs to the by-id endpoint with the new companyId in the body', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 1, companyId: 9, firstName: 'Ada' }));
    await updateContact(1, { companyId: 9, firstName: 'Ada' });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.companyId).toBe(9);
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
  });

  it('deleteContact DELETEs and resolves on 204', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await expect(deleteContact(1)).resolves.toBeUndefined();
  });
});
