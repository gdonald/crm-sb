import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import DealsListPage from '../../src/deals/DealsListPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';
import { resetIntersectionObservers, triggerLastIntersection } from '../test-setup';

const fetchMock = vi.fn();

function dealRow(overrides: Partial<{
  id: number; name: string; dealStageId: number; dealStageName: string;
  amount: string | number | null; expectedCloseDate: string | null;
}> = {}) {
  return {
    id: overrides.id ?? 1,
    name: overrides.name ?? 'A Deal',
    companyId: 10,
    dealStageId: overrides.dealStageId ?? 1,
    dealStageName: overrides.dealStageName ?? 'Discovery',
    ownerId: 5,
    leadId: null,
    amount: overrides.amount === undefined ? '1000' : overrides.amount,
    expectedCloseDate: overrides.expectedCloseDate === undefined ? '2026-12-31' : overrides.expectedCloseDate,
    position: 0,
    archivedAt: null,
    contactIds: [],
    createdAt: '2026-05-01T00:00:00Z',
    updatedAt: '2026-05-01T00:00:00Z',
  };
}

function pagedDeals(content: ReturnType<typeof dealRow>[], opts: { number?: number; totalPages?: number } = {}) {
  return jsonResponse(200, {
    content,
    page: { size: 20, number: opts.number ?? 0, totalElements: content.length, totalPages: opts.totalPages ?? 1 },
  });
}

function render(path = '/deals/list') {
  return renderWithProviders(
    <Routes>
      <Route path="/deals/list" element={<DealsListPage />} />
      <Route path="/deals/archived" element={<DealsListPage archived />} />
      <Route path="/deals/new" element={<div>NewDealPage</div>} />
    </Routes>,
    path,
  );
}

describe('DealsListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    resetIntersectionObservers();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/deals/list', href: '' });
    vi.stubGlobal('confirm', () => true);
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders deals with name, stage badge, and formatted amount', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deals?')) {
        return Promise.resolve(pagedDeals([dealRow({ name: 'Acme', amount: '5000' })]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    expect(await screen.findByRole('link', { name: 'Acme' })).toBeInTheDocument();
    expect(screen.getByText('$5,000.00')).toBeInTheDocument();
  });

  it('shows empty state', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deals?')) return Promise.resolve(pagedDeals([]));
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    expect(await screen.findByText(/no deals/i)).toBeInTheDocument();
  });

  it('shows em-dash when amount and date are null', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deals?')) {
        return Promise.resolve(pagedDeals([dealRow({ amount: null, expectedCloseDate: null })]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    await screen.findByRole('link', { name: 'A Deal' });
    expect(screen.getAllByRole('cell', { name: '—' })).toHaveLength(2);
  });

  it('shows error when query fails', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(500, { message: 'list boom' })));
    render();
    expect(await screen.findByText(/list boom/i)).toBeInTheDocument();
  });

  it('paginates via the scroll sentinel', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deals?')) {
        if (String(url).includes('page=1')) {
          return Promise.resolve(pagedDeals([dealRow({ id: 2, name: 'Page2' })], { number: 1, totalPages: 2 }));
        }
        return Promise.resolve(pagedDeals([dealRow({ id: 1, name: 'Page1' })], { number: 0, totalPages: 2 }));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    await screen.findByRole('link', { name: 'Page1' });
    triggerLastIntersection(true);
    expect(await screen.findByRole('link', { name: 'Page2' })).toBeInTheDocument();
  });

  it('does not double-fire fetchNextPage when sentinel re-fires while in flight', async () => {
    let calls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deals?')) {
        calls++;
        if (calls === 1) return Promise.resolve(pagedDeals([dealRow({ id: 1 })], { number: 0, totalPages: 3 }));
        return new Promise(() => {});
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    await screen.findByRole('link', { name: 'A Deal' });
    triggerLastIntersection(true);
    triggerLastIntersection(true);
    triggerLastIntersection(true);
    await waitFor(() => expect(calls).toBe(2));
    expect(calls).toBe(2);
  });

  it('ignores intersection events when sentinel is not visible', async () => {
    let calls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deals?')) {
        calls++;
        return Promise.resolve(pagedDeals([dealRow()], { number: 0, totalPages: 3 }));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    await screen.findByRole('link', { name: 'A Deal' });
    triggerLastIntersection(false);
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(1);
  });

  it('confirm + delete fires DELETE', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return Promise.resolve(noContentResponse());
      if (String(url).startsWith('/api/v1/deals?')) return Promise.resolve(pagedDeals([dealRow({ id: 9 })]));
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    await screen.findByRole('link', { name: 'A Deal' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([u, init]) =>
        String(u) === '/api/v1/deals/9' && init?.method === 'DELETE')).toBe(true);
    });
  });

  it('declining confirm does not call DELETE', async () => {
    vi.stubGlobal('confirm', () => false);
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deals?')) return Promise.resolve(pagedDeals([dealRow({ id: 9 })]));
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    await screen.findByRole('link', { name: 'A Deal' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('clicking New navigates to /deals/new', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deals?')) return Promise.resolve(pagedDeals([]));
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    await screen.findByText(/no deals/i);
    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    expect(await screen.findByText('NewDealPage')).toBeInTheDocument();
  });

  it('archived view shows Unarchive instead of Edit and posts to unarchive', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url).includes('/unarchive')) {
        return Promise.resolve(jsonResponse(200, dealRow({ id: 9 })));
      }
      if (String(url).startsWith('/api/v1/deals?')) return Promise.resolve(pagedDeals([dealRow({ id: 9 })]));
      return Promise.resolve(jsonResponse(404, {}));
    });
    render('/deals/archived');
    await screen.findByRole('link', { name: 'A Deal' });
    expect(screen.queryByRole('link', { name: /edit/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /unarchive/i }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([u, init]) =>
        String(u) === '/api/v1/deals/9/unarchive' && init?.method === 'POST')).toBe(true);
    });
  });
});
