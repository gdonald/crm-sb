import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createFollowup,
  deleteFollowup,
  getFollowup,
  listFollowups,
  listFollowupTypes,
  updateFollowup,
} from '../../src/followups/api';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function noContent(): Response { return new Response(null, { status: 204 }); }

describe('followups API client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/followups', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('listFollowups uses defaults sorted by whenAt desc and omits filters', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 },
    }));
    await listFollowups();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/followups?page=0&size=20&sort=whenAt%2Cdesc');
  });

  it('listFollowups includes contactId filter when provided', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [], page: { size: 10, number: 1, totalElements: 0, totalPages: 0 },
    }));
    await listFollowups({ contactId: 5, page: 1, size: 10 });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/followups?page=1&size=10&sort=whenAt%2Cdesc&contactId=5');
  });

  it('listFollowups normalizes null notes to empty string', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [{
        id: 1, userId: 1, contactId: 1, contactName: null, followupTypeId: 1,
        completed: false, notes: null, whenAt: '2026-05-01T15:00:00Z',
        createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
      }],
      page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
    }));
    const page = await listFollowups();
    expect(page.content[0].notes).toBe('');
    expect(page.content[0].contactName).toBe('');
  });

  it('getFollowup hits the by-id endpoint and normalizes notes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 7, userId: 1, contactId: 2, contactName: 'Ada Lovelace', followupTypeId: 3,
      completed: true, notes: null, whenAt: '2026-05-01T15:00:00Z',
      createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
    }));
    const f = await getFollowup(7);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/followups/7');
    expect(f.notes).toBe('');
    expect(f.contactName).toBe('Ada Lovelace');
  });

  it('createFollowup POSTs to /followups', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 1, userId: 1, contactId: 2, followupTypeId: 3,
      completed: false, notes: 'hello', whenAt: '2026-05-01T15:00:00Z',
      createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
    }));
    await createFollowup({ contactId: 2, followupTypeId: 3, whenAt: '2026-05-01T15:00:00Z', notes: 'hello' });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/followups');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      contactId: 2, followupTypeId: 3, whenAt: '2026-05-01T15:00:00Z', notes: 'hello',
    });
  });

  it('updateFollowup PUTs to the by-id endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 1, userId: 1, contactId: 2, followupTypeId: 3,
      completed: true, notes: 'done', whenAt: '2026-05-01T15:00:00Z',
      createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
    }));
    await updateFollowup(1, {
      contactId: 2, followupTypeId: 3, whenAt: '2026-05-01T15:00:00Z', completed: true, notes: 'done',
    });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/followups/1');
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
  });

  it('deleteFollowup DELETEs and resolves on 204', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await expect(deleteFollowup(1)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/followups/1');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('listFollowupTypes hits /api/v1/followup-types', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, [{ id: 1, name: 'call' }]));
    const types = await listFollowupTypes();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/followup-types');
    expect(types).toEqual([{ id: 1, name: 'call' }]);
  });
});
