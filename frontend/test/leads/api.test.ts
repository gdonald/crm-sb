import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  convertLead,
  createLead,
  deleteLead,
  getLead,
  listLeads,
  listLeadStatuses,
  updateLead,
} from '../../src/leads/api';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function noContent(): Response { return new Response(null, { status: 204 }); }

function rawLead(overrides: Partial<{
  id: number; leadStatusId: number; leadStatusName: string | null;
  firstName: string | null; lastName: string; companyName: string | null;
  phone: string | null; email: string | null; converted: boolean;
}> = {}) {
  return {
    id: overrides.id ?? 1,
    leadStatusId: overrides.leadStatusId ?? 1,
    leadStatusName: overrides.leadStatusName === undefined ? 'new' : overrides.leadStatusName,
    firstName: overrides.firstName === undefined ? 'Ada' : overrides.firstName,
    lastName: overrides.lastName ?? 'Lovelace',
    companyName: overrides.companyName === undefined ? 'Acme' : overrides.companyName,
    phone: overrides.phone === undefined ? '555-1212' : overrides.phone,
    email: overrides.email === undefined ? 'ada@example.test' : overrides.email,
    converted: overrides.converted ?? false,
    createdAt: '2026-05-01T00:00:00Z',
    updatedAt: '2026-05-01T00:00:00Z',
  };
}

describe('leads API client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/leads', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('listLeads uses defaults sorted by createdAt desc', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 },
    }));
    await listLeads();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/leads?page=0&size=20&sort=createdAt%2Cdesc');
  });

  it('listLeads includes leadStatusId filter when provided', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [], page: { size: 10, number: 1, totalElements: 0, totalPages: 0 },
    }));
    await listLeads({ leadStatusId: 5, page: 1, size: 10 });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/leads?page=1&size=10&sort=createdAt%2Cdesc&leadStatusId=5');
  });

  it('listLeads normalizes null fields to empty strings', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [rawLead({
        firstName: null, companyName: null, phone: null, email: null, leadStatusName: null,
      })],
      page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
    }));
    const page = await listLeads();
    expect(page.content[0].firstName).toBe('');
    expect(page.content[0].companyName).toBe('');
    expect(page.content[0].phone).toBe('');
    expect(page.content[0].email).toBe('');
    expect(page.content[0].leadStatusName).toBe('');
  });

  it('getLead hits the by-id endpoint and normalizes nulls', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, rawLead({ id: 7, email: null })));
    const l = await getLead(7);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/leads/7');
    expect(l.email).toBe('');
  });

  it('createLead POSTs to /leads', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, rawLead()));
    await createLead({ lastName: 'Lovelace', email: 'ada@example.test' });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/leads');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      lastName: 'Lovelace', email: 'ada@example.test',
    });
  });

  it('updateLead PUTs to the by-id endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, rawLead()));
    await updateLead(1, {
      lastName: 'Byron', email: 'a@b.test', leadStatusId: 2,
    });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/leads/1');
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
  });

  it('deleteLead DELETEs and resolves on 204', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await expect(deleteLead(1)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/leads/1');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('convertLead POSTs to the convert endpoint and returns the result', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { leadId: 1, companyId: 2, contactId: 3 }));
    const result = await convertLead(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/leads/1/convert');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(result).toEqual({ leadId: 1, companyId: 2, contactId: 3 });
  });

  it('getLead exposes the converted flag', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, rawLead({ converted: true, leadStatusName: 'converted' })));
    const l = await getLead(1);
    expect(l.converted).toBe(true);
  });

  it('listLeadStatuses hits /api/v1/lead-statuses', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, [{ id: 1, name: 'new' }]));
    const statuses = await listLeadStatuses();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/lead-statuses');
    expect(statuses).toEqual([{ id: 1, name: 'new' }]);
  });
});
