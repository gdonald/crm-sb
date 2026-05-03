import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  archiveDeal,
  createDeal,
  deleteDeal,
  getDeal,
  listBoardDeals,
  listDeals,
  listDealStages,
  listDealsForCompany,
  listDealsForContact,
  moveDeal,
  unarchiveDeal,
  updateDeal,
} from '../../src/deals/api';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function noContent(): Response { return new Response(null, { status: 204 }); }

function rawDeal(overrides: Partial<{
  id: number; name: string; companyId: number; dealStageId: number; dealStageName: string;
  ownerId: number; leadId: number | null; amount: number | string | null;
  expectedCloseDate: string | null; position: number; archivedAt: string | null;
  contactIds: number[];
}> = {}) {
  return {
    id: overrides.id ?? 1,
    name: overrides.name ?? 'Big Deal',
    companyId: overrides.companyId ?? 10,
    dealStageId: overrides.dealStageId ?? 100,
    dealStageName: overrides.dealStageName ?? 'Discovery',
    ownerId: overrides.ownerId ?? 5,
    leadId: overrides.leadId === undefined ? null : overrides.leadId,
    amount: overrides.amount === undefined ? '12345.67' : overrides.amount,
    expectedCloseDate: overrides.expectedCloseDate === undefined ? '2026-12-31' : overrides.expectedCloseDate,
    position: overrides.position ?? 0,
    archivedAt: overrides.archivedAt === undefined ? null : overrides.archivedAt,
    contactIds: overrides.contactIds ?? [],
    createdAt: '2026-05-01T00:00:00Z',
    updatedAt: '2026-05-01T00:00:00Z',
  };
}

describe('deals API client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/deals', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('listDeals uses defaults without archived', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 },
    }));
    await listDeals();
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deals?page=0&size=20&sort=createdAt%2Cdesc');
  });

  it('listDeals adds archived flag when requested', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 },
    }));
    await listDeals({ archived: true });
    expect(String(fetchMock.mock.calls[0][0])).toContain('archived=true');
  });

  it('listDeals coerces amount strings to numbers and preserves nulls', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [rawDeal({ amount: '99.50' }), rawDeal({ id: 2, amount: null })],
      page: { size: 20, number: 0, totalElements: 2, totalPages: 1 },
    }));
    const page = await listDeals();
    expect(page.content[0].amount).toBe(99.5);
    expect(page.content[1].amount).toBeNull();
  });

  it('listBoardDeals fetches the board endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, [rawDeal()]));
    const list = await listBoardDeals();
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deals/board');
    expect(list).toHaveLength(1);
    expect(list[0].amount).toBe(12345.67);
  });

  it('getDeal hits the by-id endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, rawDeal({ id: 7 })));
    const d = await getDeal(7);
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deals/7');
    expect(d.id).toBe(7);
  });

  it('createDeal POSTs to /deals', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, rawDeal()));
    await createDeal({ name: 'X', companyId: 1, dealStageId: 2, ownerId: 3 });
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deals');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  });

  it('updateDeal PUTs to /deals/:id', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, rawDeal()));
    await updateDeal(1, { name: 'X', companyId: 1, dealStageId: 2, ownerId: 3 });
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deals/1');
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
  });

  it('moveDeal PATCHes to the move endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, rawDeal({ position: 4 })));
    const out = await moveDeal(1, { dealStageId: 2, position: 4 });
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deals/1/move');
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
    expect(out.position).toBe(4);
  });

  it('archiveDeal POSTs to the archive endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, rawDeal({ archivedAt: '2026-05-02T00:00:00Z' })));
    const out = await archiveDeal(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deals/1/archive');
    expect(out.archivedAt).toBe('2026-05-02T00:00:00Z');
  });

  it('unarchiveDeal POSTs to the unarchive endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, rawDeal({ archivedAt: null })));
    await unarchiveDeal(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deals/1/unarchive');
  });

  it('deleteDeal DELETEs and resolves on 204', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await expect(deleteDeal(1)).resolves.toBeUndefined();
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deals/1');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('listDealsForCompany hits the company-scoped endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, [rawDeal()]));
    const list = await listDealsForCompany(7);
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/companies/7/deals');
    expect(list).toHaveLength(1);
  });

  it('listDealsForContact hits the contact-scoped endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, [rawDeal()]));
    const list = await listDealsForContact(11);
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/contacts/11/deals');
    expect(list).toHaveLength(1);
  });

  it('listDealStages hits /api/v1/deal-stages', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, [
      { id: 1, name: 'Discovery', position: 0, closed: false },
    ]));
    const stages = await listDealStages();
    expect(String(fetchMock.mock.calls[0][0])).toBe('/api/v1/deal-stages');
    expect(stages).toHaveLength(1);
  });
});
