import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import CompanyDetailPage from './CompanyDetailPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const company = {
  id: 5, name: 'Acme', domain: 'acme.test', industry: 'SaaS', size: '50-200', notes: 'lead',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
};

function pagedContacts(content: { id: number; firstName: string; email?: string }[] = []) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, companyId: 5, firstName: c.firstName, lastName: null,
      email: c.email ?? null, phone: null, title: null, notes: null,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 50, number: 0, totalElements: content.length, totalPages: 1 },
  });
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
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, company))
      .mockResolvedValueOnce(pagedContacts([{ id: 9, firstName: 'Ada', email: 'ada@acme.test' }]));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    await screen.findByRole('heading', { name: 'Acme' });
    expect(screen.getByText('SaaS')).toBeInTheDocument();
    expect(await screen.findByText('ada@acme.test')).toBeInTheDocument();
  });

  it('shows the empty contacts message when there are none', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, company))
      .mockResolvedValueOnce(pagedContacts([]));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    expect(await screen.findByText(/no contacts yet/i)).toBeInTheDocument();
  });

  it('does NOT delete when the user cancels the confirm dialog', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, company))
      .mockResolvedValueOnce(pagedContacts([]));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    await screen.findByRole('heading', { name: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('renders dashes for a company with no domain/industry/size/notes', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, name: 'Bare', domain: null, industry: null, size: null, notes: null,
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedContacts([]));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    await screen.findByRole('heading', { name: 'Bare' });
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByRole('link', { name: /\.test/i })).not.toBeInTheDocument();
  });

  it('shows the loading spinner while the company query is pending', () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {})).mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    expect(document.querySelector('.spinner-border')).toBeInTheDocument();
  });

  it('renders the contacts spinner while contacts are loading', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, company))
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    await screen.findByRole('heading', { name: 'Acme' });
    expect(document.querySelector('.spinner-border-sm') ?? document.querySelectorAll('.spinner-border').length).toBeTruthy();
  });

  it('shows the contacts error alert when contacts fetch fails', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, company))
      .mockResolvedValueOnce(jsonResponse(500, { message: 'contacts boom' }));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    expect(await screen.findByText(/contacts boom/i)).toBeInTheDocument();
  });

  it('deletes the company and navigates to the list page', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, company))
      .mockResolvedValueOnce(pagedContacts([]))
      .mockResolvedValueOnce(noContentResponse());
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
        <Route path="/companies" element={<div>companies-list</div>} />
      </Routes>,
      '/companies/5',
    );
    await screen.findByRole('heading', { name: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(screen.getByText('companies-list')).toBeInTheDocument());
  });

  it('does NOT delete the contact when the row Delete confirm is cancelled', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, company))
      .mockResolvedValueOnce(pagedContacts([{ id: 9, firstName: 'Ada' }]));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    await screen.findByRole('cell', { name: /ada/i });
    const rowDelete = screen.getAllByRole('button', { name: /^delete$/i }).find((b) => b.classList.contains('btn-sm'))!;
    fireEvent.click(rowDelete);
    expect(fetchMock.mock.calls.some(([url, init]) =>
      String(url).startsWith('/api/v1/contacts/9') && init?.method === 'DELETE')).toBe(false);
  });

  it('deletes a contact via the row Delete button', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, company))
      .mockResolvedValueOnce(pagedContacts([{ id: 9, firstName: 'Ada' }]))
      .mockResolvedValueOnce(noContentResponse())
      .mockResolvedValueOnce(pagedContacts([]));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    await screen.findByRole('cell', { name: /ada/i });
    const rowDelete = screen.getAllByRole('button', { name: /^delete$/i }).find((b) => b.classList.contains('btn-sm'))!;
    fireEvent.click(rowDelete);
    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(([url, init]) =>
        String(url).startsWith('/api/v1/contacts/9') && init?.method === 'DELETE');
      expect(deleteCall).toBeDefined();
    });
  });

  it('shows "Deleting…" on the delete button while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, company))
      .mockResolvedValueOnce(pagedContacts([]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    await screen.findByRole('heading', { name: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(await screen.findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('shows the load error when the company fetch fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'company not found' }));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id" element={<CompanyDetailPage />} />
      </Routes>,
      '/companies/5',
    );
    await waitFor(() => expect(screen.getByText(/company not found/i)).toBeInTheDocument());
  });
});
