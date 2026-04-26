import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormRecordsListPage from '../../src/forms/FormRecordsListPage';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const formResponse = () => jsonResponse(200, {
  id: 1, name: 'Contact Us', active: true, recordCount: 2,
  fields: [],
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
});

function pagedRecords(
  content: { id: number; userId?: number; createdAt?: string }[],
  totalPages = 1,
) {
  return jsonResponse(200, {
    content: content.map((r) => ({
      id: r.id, formId: 1, userId: r.userId ?? 7,
      values: [],
      createdAt: r.createdAt ?? '2026-04-25T20:00:00Z',
      updatedAt: r.createdAt ?? '2026-04-25T20:00:00Z',
    })),
    page: { size: 20, number: 0, totalElements: content.length, totalPages },
  });
}

describe('FormRecordsListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms/1/records', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the records list with detail links', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(pagedRecords([
        { id: 100, userId: 7 },
        { id: 101, userId: 7 },
      ]));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records" element={<FormRecordsListPage />} /></Routes>,
      '/forms/1/records',
    );
    expect(await screen.findByRole('heading', { name: /Contact Us — submissions/i })).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /^10[01]$/ });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', '/forms/1/records/100');
  });

  it('shows empty state when there are no submissions', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(pagedRecords([]));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records" element={<FormRecordsListPage />} /></Routes>,
      '/forms/1/records',
    );
    expect(await screen.findByText(/no submissions yet/i)).toBeInTheDocument();
  });

  it('shows the form load error', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'form not found' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records" element={<FormRecordsListPage />} /></Routes>,
      '/forms/1/records',
    );
    expect(await screen.findByText(/form not found/i)).toBeInTheDocument();
  });

  it('shows the records load error', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(jsonResponse(500, { message: 'records boom' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records" element={<FormRecordsListPage />} /></Routes>,
      '/forms/1/records',
    );
    expect(await screen.findByText(/records boom/i)).toBeInTheDocument();
  });

  it('paginates with Next/Prev when there are multiple pages', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/forms/1/records?')) {
        return Promise.resolve(pagedRecords([{ id: 100 }], 3));
      }
      return Promise.resolve(formResponse());
    });
    renderWithProviders(
      <Routes><Route path="/forms/:id/records" element={<FormRecordsListPage />} /></Routes>,
      '/forms/1/records',
    );
    await screen.findByRole('link', { name: '100' });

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
