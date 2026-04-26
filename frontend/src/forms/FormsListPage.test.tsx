import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormsListPage from './FormsListPage';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

function pagedForms(
  content: { id: number; name: string; active?: boolean; recordCount?: number }[],
  totalPages = 1,
) {
  return jsonResponse(200, {
    content: content.map((f) => ({
      id: f.id, uuid: `u-${f.id}`, name: f.name, active: f.active ?? true,
      recordCount: f.recordCount ?? 0,
      fields: [],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 20, number: 0, totalElements: content.length, totalPages },
  });
}

describe('FormsListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders forms returned from the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedForms([
      { id: 1, name: 'Contact Us', recordCount: 3 },
      { id: 2, name: 'Survey', active: false, recordCount: 0 },
    ]));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    expect(await screen.findByRole('link', { name: 'Contact Us' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Survey' })).toBeInTheDocument();
    expect(screen.getByText('Inactive')).toBeInTheDocument();

    const fillOutLinks = screen.getAllByRole('link', { name: /fill out/i });
    expect(fillOutLinks).toHaveLength(2);
    expect(fillOutLinks[0]).toHaveAttribute('href', '/forms/1/submit');

    const recordsLinks = screen.getAllByRole('link', { name: /records \(/i });
    expect(recordsLinks).toHaveLength(2);
    expect(recordsLinks[0]).toHaveTextContent('Records (3)');
    expect(recordsLinks[0]).toHaveAttribute('href', '/forms/1/records');
    expect(recordsLinks[1]).toHaveTextContent('Records (0)');
  });

  it('shows empty state when no forms are returned', async () => {
    fetchMock.mockResolvedValueOnce(pagedForms([]));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    expect(await screen.findByText(/no forms yet/i)).toBeInTheDocument();
  });

  it('shows error alert when the list query fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'kaboom' }));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    expect(await screen.findByText(/kaboom/i)).toBeInTheDocument();
  });

  it('paginates with Next/Prev buttons when there are multiple pages', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(pagedForms([{ id: 1, name: 'A' }], 3)));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    await screen.findByRole('link', { name: 'A' });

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
