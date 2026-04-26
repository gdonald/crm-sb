import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import CompaniesListPage from '../../src/companies/CompaniesListPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

function pagedCompanies(content: { id: number; name: string }[], totalPages = 1) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, name: c.name,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 20, number: 0, totalElements: content.length, totalPages },
  });
}

describe('CompaniesListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/companies', href: '' });
    vi.stubGlobal('confirm', vi.fn(() => true));
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders companies returned from the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies([
      { id: 1, name: 'Acme' },
      { id: 2, name: 'Globex' },
    ]));
    renderWithProviders(
      <Routes>
        <Route path="/companies" element={<CompaniesListPage />} />
      </Routes>,
      '/companies',
    );
    expect(await screen.findByRole('link', { name: 'Acme' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Globex' })).toBeInTheDocument();
  });

  it('shows an error alert when the list query fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'boom' }));
    renderWithProviders(
      <Routes>
        <Route path="/companies" element={<CompaniesListPage />} />
      </Routes>,
      '/companies',
    );
    expect(await screen.findByText(/boom/i)).toBeInTheDocument();
  });

  it('shows the empty-state message when no companies are returned', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies([]));
    renderWithProviders(
      <Routes>
        <Route path="/companies" element={<CompaniesListPage />} />
      </Routes>,
      '/companies',
    );
    expect(await screen.findByText(/no companies yet/i)).toBeInTheDocument();
  });

  it('refetches when the search form is submitted with a query', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]));
    renderWithProviders(
      <Routes>
        <Route path="/companies" element={<CompaniesListPage />} />
      </Routes>,
      '/companies',
    );
    await screen.findByRole('link', { name: 'Acme' });

    fireEvent.change(screen.getByPlaceholderText(/search by name/i), { target: { value: 'acme' } });
    fireEvent.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() => {
      const called = fetchMock.mock.calls.some(([url]) => String(url).includes('q=acme'));
      expect(called).toBe(true);
    });
  });

  it('shows an Edit link for each company row', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]));
    renderWithProviders(
      <Routes>
        <Route path="/companies" element={<CompaniesListPage />} />
      </Routes>,
      '/companies',
    );
    const edit = await screen.findByRole('link', { name: /^edit$/i });
    expect(edit).toHaveAttribute('href', '/companies/1/edit');
  });

  it('deletes a company via the row Delete button', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(noContentResponse())
      .mockResolvedValueOnce(pagedCompanies([]));
    renderWithProviders(
      <Routes>
        <Route path="/companies" element={<CompaniesListPage />} />
      </Routes>,
      '/companies',
    );
    await screen.findByRole('link', { name: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(([url, init]) =>
        String(url).startsWith('/api/v1/companies/1') && init?.method === 'DELETE');
      expect(deleteCall).toBeDefined();
    });
  });

  it('does NOT delete the company when the Delete confirm is cancelled', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    fetchMock.mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]));
    renderWithProviders(
      <Routes>
        <Route path="/companies" element={<CompaniesListPage />} />
      </Routes>,
      '/companies',
    );
    await screen.findByRole('link', { name: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('paginates with Next/Prev buttons when there are multiple pages', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }], 3)));
    renderWithProviders(
      <Routes>
        <Route path="/companies" element={<CompaniesListPage />} />
      </Routes>,
      '/companies',
    );
    await screen.findByRole('link', { name: 'Acme' });

    const activePage = () => document.querySelector('.page-item.active')?.textContent?.trim() ?? '';
    expect(activePage()).toMatch(/^1\s*\/\s*3/);

    const next = () => screen.getByRole('list').querySelectorAll('.page-link')[2] as HTMLElement;
    const prev = () => screen.getByRole('list').querySelectorAll('.page-link')[0] as HTMLElement;

    fireEvent.click(next());
    await waitFor(() => expect(activePage()).toMatch(/^2\s*\/\s*3/));

    fireEvent.click(prev());
    await waitFor(() => expect(activePage()).toMatch(/^1\s*\/\s*3/));
  });
});
