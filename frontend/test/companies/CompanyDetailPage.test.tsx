import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import CompanyDetailPage from '../../src/companies/CompanyDetailPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const company = {
  id: 5, name: 'Acme',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
};

function pagedContacts(content: { id: number; firstName: string; email?: string }[] = []) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, companyId: 5, firstName: c.firstName, lastName: null,
      email: c.email ?? null,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 50, number: 0, totalElements: content.length, totalPages: 1 },
  });
}

function dealsList(deals: { id: number; name: string; stage?: string; amount?: string | null }[] = []) {
  return jsonResponse(200, deals.map((d) => ({
    id: d.id, name: d.name, companyId: 5,
    dealStageId: 1, dealStageName: d.stage ?? 'Discovery',
    ownerId: 5, leadId: null,
    amount: d.amount === undefined ? '500' : d.amount,
    expectedCloseDate: null, position: 0, archivedAt: null, contactIds: [],
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  })));
}

interface MockOpts {
  company?: Response | (() => Response | Promise<Response>);
  contacts?: Response | (() => Response | Promise<Response>);
  contactDelete?: Response | (() => Response | Promise<Response>);
  deals?: Response | (() => Response | Promise<Response>);
  contactsAfterDelete?: Response;
}

function applyMock(opts: MockOpts = {}) {
  let contactsCall = 0;
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'DELETE' && u.startsWith('/api/v1/contacts/')) {
      const r = opts.contactDelete ?? noContentResponse();
      return Promise.resolve(typeof r === 'function' ? r() : r);
    }
    if (u === '/api/v1/companies/5') {
      const r = opts.company ?? jsonResponse(200, company);
      return Promise.resolve(typeof r === 'function' ? r() : r);
    }
    if (u.startsWith('/api/v1/companies/5/contacts')) {
      contactsCall++;
      if (contactsCall > 1 && opts.contactsAfterDelete) {
        return Promise.resolve(opts.contactsAfterDelete.clone());
      }
      const r = opts.contacts ?? pagedContacts([]);
      return Promise.resolve(typeof r === 'function' ? r() : r);
    }
    if (u === '/api/v1/companies/5/deals') {
      const r = opts.deals ?? dealsList([]);
      return Promise.resolve(typeof r === 'function' ? r() : r);
    }
    return Promise.resolve(jsonResponse(404, {}));
  });
}

function render() {
  renderWithProviders(
    <Routes>
      <Route path="/companies/:id" element={<CompanyDetailPage />} />
    </Routes>,
    '/companies/5',
  );
}

describe('CompanyDetailPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/companies/5', href: '' });
    vi.stubGlobal('confirm', vi.fn(() => true));
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders company details and its contacts', async () => {
    applyMock({ contacts: pagedContacts([{ id: 9, firstName: 'Ada', email: 'ada@acme.test' }]) });
    render();
    await screen.findByRole('heading', { name: 'Acme' });
    expect(await screen.findByText('ada@acme.test')).toBeInTheDocument();
  });

  it('shows the empty contacts message when there are none', async () => {
    applyMock();
    render();
    expect(await screen.findByText(/no contacts yet/i)).toBeInTheDocument();
  });

  it('shows the loading spinner while the company query is pending', () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    render();
    expect(document.querySelector('.spinner-border')).toBeInTheDocument();
  });

  it('renders the contacts spinner while contacts are loading', async () => {
    applyMock({ contacts: () => new Response(null, { status: 200 }) as never });
    fetchMock.mockImplementation((url: string) => {
      const u = String(url);
      if (u === '/api/v1/companies/5') return Promise.resolve(jsonResponse(200, company));
      if (u.startsWith('/api/v1/companies/5/contacts')) return new Promise(() => {});
      if (u === '/api/v1/companies/5/deals') return Promise.resolve(dealsList([]));
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    await screen.findByRole('heading', { name: 'Acme' });
    expect(document.querySelectorAll('.spinner-border').length).toBeGreaterThan(0);
  });

  it('shows the contacts error alert when contacts fetch fails', async () => {
    applyMock({ contacts: jsonResponse(500, { message: 'contacts boom' }) });
    render();
    expect(await screen.findByText(/contacts boom/i)).toBeInTheDocument();
  });

  it('does NOT delete the contact when the row Delete confirm is cancelled', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    applyMock({ contacts: pagedContacts([{ id: 9, firstName: 'Ada' }]) });
    render();
    await screen.findByRole('cell', { name: /ada/i });
    const rowDelete = screen.getAllByRole('button', { name: /^delete$/i }).find((b) => b.classList.contains('btn-sm'))!;
    fireEvent.click(rowDelete);
    expect(fetchMock.mock.calls.some(([url, init]) =>
      String(url).startsWith('/api/v1/contacts/9') && init?.method === 'DELETE')).toBe(false);
  });

  it('deletes a contact via the row Delete button', async () => {
    applyMock({
      contacts: pagedContacts([{ id: 9, firstName: 'Ada' }]),
      contactsAfterDelete: pagedContacts([]),
    });
    render();
    await screen.findByRole('cell', { name: /ada/i });
    const rowDelete = screen.getAllByRole('button', { name: /^delete$/i }).find((b) => b.classList.contains('btn-sm'))!;
    fireEvent.click(rowDelete);
    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(([url, init]) =>
        String(url).startsWith('/api/v1/contacts/9') && init?.method === 'DELETE');
      expect(deleteCall).toBeDefined();
    });
  });

  it('shows the load error when the company fetch fails', async () => {
    applyMock({ company: jsonResponse(404, { message: 'company not found' }) });
    render();
    await waitFor(() => expect(screen.getByText(/company not found/i)).toBeInTheDocument());
  });

  it('renders the company deals section with name and amount', async () => {
    applyMock({ deals: dealsList([{ id: 21, name: 'Acme deal', amount: '750' }]) });
    render();
    expect(await screen.findByRole('link', { name: 'Acme deal' })).toBeInTheDocument();
    expect(screen.getByText('$750.00')).toBeInTheDocument();
  });

  it('shows empty state for deals when there are none', async () => {
    applyMock();
    render();
    expect(await screen.findByText(/no deals yet/i)).toBeInTheDocument();
  });

  it('shows the deals error alert when deals fetch fails', async () => {
    applyMock({ deals: jsonResponse(500, { message: 'deals boom' }) });
    render();
    expect(await screen.findByText(/deals boom/i)).toBeInTheDocument();
  });

  it('renders the deals spinner while deals are loading', async () => {
    fetchMock.mockImplementation((url: string) => {
      const u = String(url);
      if (u === '/api/v1/companies/5') return Promise.resolve(jsonResponse(200, company));
      if (u.startsWith('/api/v1/companies/5/contacts')) return Promise.resolve(pagedContacts([]));
      if (u === '/api/v1/companies/5/deals') return new Promise(() => {});
      return Promise.resolve(jsonResponse(404, {}));
    });
    render();
    await screen.findByRole('heading', { name: 'Acme' });
    expect(document.querySelectorAll('.spinner-border').length).toBeGreaterThan(0);
  });

  it('renders em-dash when a deal amount is null', async () => {
    applyMock({ deals: dealsList([{ id: 21, name: 'NoMoney', amount: null }]) });
    render();
    await screen.findByRole('link', { name: 'NoMoney' });
    // contacts has no rows so the only "—" must come from the deal amount
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});
