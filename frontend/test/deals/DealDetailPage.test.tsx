import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import DealDetailPage from '../../src/deals/DealDetailPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const STAGES_OPEN = [
  { id: 1, name: 'Discovery', position: 0, closed: false },
  { id: 2, name: 'Closed Won', position: 1, closed: true },
];

function deal(overrides: Partial<{
  id: number; name: string; dealStageId: number; dealStageName: string;
  amount: string | number | null; archivedAt: string | null; contactIds: number[];
}> = {}) {
  return {
    id: overrides.id ?? 7,
    name: overrides.name ?? 'Big Deal',
    companyId: 10,
    dealStageId: overrides.dealStageId ?? 1,
    dealStageName: overrides.dealStageName ?? 'Discovery',
    ownerId: 5,
    leadId: null,
    amount: overrides.amount === undefined ? '500' : overrides.amount,
    expectedCloseDate: '2026-12-31',
    position: 0,
    archivedAt: overrides.archivedAt ?? null,
    contactIds: overrides.contactIds ?? [],
    createdAt: '2026-05-01T00:00:00Z',
    updatedAt: '2026-05-01T00:00:00Z',
  };
}

function defaultMock(extra?: (url: string, init?: RequestInit) => Response | undefined) {
  return (url: string, init?: RequestInit) => {
    const handled = extra?.(url, init);
    if (handled) return Promise.resolve(handled);
    if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES_OPEN));
    if (String(url) === '/api/v1/companies/10') {
      return Promise.resolve(jsonResponse(200, { id: 10, name: 'Acme', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', contactCount: 0 }));
    }
    return Promise.resolve(jsonResponse(404, {}));
  };
}

function renderDetail(id = 7) {
  return renderWithProviders(
    <Routes>
      <Route path="/deals/:id" element={<DealDetailPage />} />
      <Route path="/deals" element={<div>DealsList</div>} />
    </Routes>,
    `/deals/${id}`,
  );
}

describe('DealDetailPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/deals/7', href: '' });
    vi.stubGlobal('confirm', () => true);
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders deal name, stage badge, and amount', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal());
    }));
    renderDetail();
    expect(await screen.findByRole('heading', { name: /big deal/i })).toBeInTheDocument();
    expect(screen.getByText('$500.00')).toBeInTheDocument();
  });

  it('shows error alert when load fails', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(500, { message: 'load boom' });
    }));
    renderDetail();
    expect(await screen.findByText(/load boom/i)).toBeInTheDocument();
  });

  it('shows Archive only when stage is closed and deal not archived', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal({ dealStageId: 2, dealStageName: 'Closed Won' }));
    }));
    renderDetail();
    expect(await screen.findByRole('button', { name: /^archive$/i })).toBeInTheDocument();
  });

  it('archive POSTs to archive endpoint', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, deal({ dealStageId: 2, dealStageName: 'Closed Won' }));
      }
      if (init?.method === 'POST' && String(url).includes('/archive')) {
        return jsonResponse(200, deal({ dealStageId: 2, dealStageName: 'Closed Won', archivedAt: '2026-05-02T00:00:00Z' }));
      }
    }));
    renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^archive$/i }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([u, init]) =>
        String(u) === '/api/v1/deals/7/archive' && init?.method === 'POST')).toBe(true);
    });
  });

  it('shows Unarchive when archived and POSTs to unarchive', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, deal({ archivedAt: '2026-05-02T00:00:00Z' }));
      }
      if (init?.method === 'POST' && String(url).includes('/unarchive')) {
        return jsonResponse(200, deal({ archivedAt: null }));
      }
    }));
    renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: /unarchive/i }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([u, init]) =>
        String(u) === '/api/v1/deals/7/unarchive' && init?.method === 'POST')).toBe(true);
    });
  });

  it('delete confirms then DELETEs and navigates back to list', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, deal());
      }
      if (init?.method === 'DELETE') return noContentResponse();
    }));
    renderDetail();
    await screen.findByRole('heading', { name: /big deal/i });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(screen.getByText('DealsList')).toBeInTheDocument());
  });

  it('lists linked contacts by name', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal({ contactIds: [100] }));
      if (String(url) === '/api/v1/contacts/100') {
        return jsonResponse(200, { id: 100, companyId: 10, firstName: 'Ada', lastName: 'Lovelace', email: null, createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z' });
      }
    }));
    renderDetail();
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
  });

  it('shows empty state when no contacts linked', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal());
    }));
    renderDetail();
    expect(await screen.findByText(/no contacts linked/i)).toBeInTheDocument();
  });

  it('shows em-dash when amount and date are null', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') {
        return jsonResponse(200, { ...deal(), amount: null, expectedCloseDate: null });
      }
    }));
    renderDetail();
    await screen.findByRole('heading', { name: /big deal/i });
    const dashes = screen.getAllByText('—');
    expect(dashes.length).toBeGreaterThanOrEqual(2);
  });

  it('renders a fallback when company query has no data', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal());
      if (String(url) === '/api/v1/companies/10') return jsonResponse(404, { message: 'gone' });
    }));
    renderDetail();
    await screen.findByRole('heading', { name: /big deal/i });
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('shows Archived badge when the deal is archived', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal({ archivedAt: '2026-05-02T00:00:00Z' }));
    }));
    renderDetail();
    expect(await screen.findByText('Archived')).toBeInTheDocument();
  });

  it('renders Contact #N unavailable when a contact lookup returns 404', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal({ contactIds: [42] }));
      if (String(url) === '/api/v1/contacts/42') return jsonResponse(404, { message: 'no' });
    }));
    renderDetail();
    expect(await screen.findByText(/contact #42 unavailable/i)).toBeInTheDocument();
  });

  it('shows a spinner while a contact lookup is loading', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal({ contactIds: [42] }));
      if (String(url) === '/api/v1/contacts/42') return new Promise(() => {}) as never;
    }));
    renderDetail();
    await screen.findByRole('heading', { name: /big deal/i });
    expect(document.querySelectorAll('.spinner-border-sm').length).toBeGreaterThan(0);
  });

  it('shows pending text while archive is in flight', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, deal({ dealStageId: 2, dealStageName: 'Closed Won' }));
      }
      if (init?.method === 'POST' && String(url).includes('/archive')) return new Promise(() => {}) as never;
    }));
    renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^archive$/i }));
    expect(await within(dialog).findByRole('button', { name: /archiving/i })).toBeDisabled();
  });

  it('shows pending text while unarchive is in flight', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, deal({ archivedAt: '2026-05-02T00:00:00Z' }));
      }
      if (init?.method === 'POST' && String(url).includes('/unarchive')) return new Promise(() => {}) as never;
    }));
    renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: /^unarchive$/i }));
    expect(await screen.findByRole('button', { name: /unarchiving/i })).toBeDisabled();
  });

  it('shows error alert when archive mutation fails', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, deal({ dealStageId: 2, dealStageName: 'Closed Won' }));
      }
      if (init?.method === 'POST' && String(url).includes('/archive')) {
        return jsonResponse(409, { message: 'archive boom' });
      }
    }));
    renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^archive$/i }));
    expect(await within(dialog).findByText(/archive boom/i)).toBeInTheDocument();
  });

  it('shows error alert when unarchive mutation fails', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, deal({ archivedAt: '2026-05-02T00:00:00Z' }));
      }
      if (init?.method === 'POST' && String(url).includes('/unarchive')) {
        return jsonResponse(409, { message: 'unarchive boom' });
      }
    }));
    renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: /^unarchive$/i }));
    expect(await screen.findByText(/unarchive boom/i)).toBeInTheDocument();
  });

  it('shows error alert when delete mutation fails', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, deal());
      }
      if (init?.method === 'DELETE') return jsonResponse(409, { message: 'delete boom' });
    }));
    renderDetail();
    await screen.findByRole('heading', { name: /big deal/i });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(await screen.findByText(/delete boom/i)).toBeInTheDocument();
  });

  it('declining the delete confirm does not call DELETE', async () => {
    vi.stubGlobal('confirm', () => false);
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal());
    }));
    renderDetail();
    await screen.findByRole('heading', { name: /big deal/i });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await new Promise((r) => setTimeout(r, 30));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('clicking Edit opens the edit-deal modal and submitting closes it', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && init?.method === 'PUT') {
        return jsonResponse(200, deal({ name: 'Renamed' }));
      }
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal());
      if (String(url).startsWith('/api/v1/companies?')) {
        return jsonResponse(200, { content: [{ id: 10, name: 'Acme', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', contactCount: 0 }], page: { size: 200, number: 0, totalElements: 1, totalPages: 1 } });
      }
      if (String(url).startsWith('/api/v1/tenant/users')) {
        return jsonResponse(200, { content: [{ id: 5, email: 'owner@x.test', firstName: 'O', lastName: 'X', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z' }], page: { size: 200, number: 0, totalElements: 1, totalPages: 1 } });
      }
      if (String(url).startsWith('/api/v1/deal-stages')) {
        return jsonResponse(200, [
          { id: 1, name: 'Discovery', position: 0, closed: false },
          { id: 2, name: 'Closed Won', position: 1, closed: true },
        ]);
      }
    }));
    renderDetail();
    await screen.findByRole('heading', { name: /big deal/i });
    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByLabelText(/^name$/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('cancel button on the archive modal closes it without calling the API', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal({ dealStageId: 2, dealStageName: 'Closed Won' }));
    }));
    renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([u, init]) =>
      String(u).includes('/archive') && init?.method === 'POST')).toBe(false);
  });

  it('clicking the modal close X on the archive modal closes it', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(200, deal({ dealStageId: 2, dealStageName: 'Closed Won' }));
    }));
    renderDetail();
    fireEvent.click(await screen.findByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText(/^close$/i));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
