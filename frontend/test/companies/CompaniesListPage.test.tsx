import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import CompaniesListPage from '../../src/companies/CompaniesListPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';
import { resetIntersectionObservers, triggerLastIntersection } from '../test-setup';

const fetchMock = vi.fn();

function pagedCompanies(
  content: { id: number; name: string }[],
  opts: { number?: number; totalPages?: number; totalElements?: number } = {},
) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, name: c.name,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: {
      size: 20,
      number: opts.number ?? 0,
      totalElements: opts.totalElements ?? content.length,
      totalPages: opts.totalPages ?? 1,
    },
  });
}

function renderList() {
  return renderWithProviders(
    <Routes>
      <Route path="/companies" element={<CompaniesListPage />} />
    </Routes>,
    '/companies',
  );
}

describe('CompaniesListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    resetIntersectionObservers();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/companies', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders companies returned from the API as links to their detail page', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies([
      { id: 1, name: 'Acme' },
      { id: 2, name: 'Globex' },
    ]));
    renderList();
    expect(await screen.findByRole('link', { name: 'Acme' })).toHaveAttribute('href', '/companies/1');
    expect(screen.getByRole('link', { name: 'Globex' })).toHaveAttribute('href', '/companies/2');
  });

  it('shows an error alert when the list query fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'boom' }));
    renderList();
    expect(await screen.findByText(/boom/i)).toBeInTheDocument();
  });

  it('shows the empty-state message when no companies are returned', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies([]));
    renderList();
    expect(await screen.findByText(/no companies yet/i)).toBeInTheDocument();
  });

  it('loads the first page with size=20 sorted by name asc and shows the scroll sentinel when more pages exist', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies(
      [{ id: 1, name: 'Acme' }],
      { number: 0, totalPages: 3, totalElements: 50 },
    ));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('page=0');
    expect(url).toContain('size=20');
    expect(url).toContain('sort=name%2Casc');
    expect(screen.getByTestId('companies-scroll-sentinel')).toBeInTheDocument();
    expect(screen.getByText(/scroll for more/i)).toBeInTheDocument();
  });

  it('toggles name sort between asc and desc when the column header is clicked', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedCompanies([{ id: 2, name: 'Zeta' }]))
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    expect(screen.getByRole('columnheader', { name: /^name/i })).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(screen.getByRole('button', { name: /^name/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=name%2Cdesc');
    });
    await screen.findByRole('link', { name: 'Zeta' });
    expect(screen.getByRole('columnheader', { name: /^name/i })).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(screen.getByRole('button', { name: /^name/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=name%2Casc');
    });
    await screen.findByRole('link', { name: 'Acme' });
    expect(screen.getByRole('columnheader', { name: /^name/i })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('does NOT show the scroll sentinel on a single-page result', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies(
      [{ id: 1, name: 'Acme' }],
      { number: 0, totalPages: 1 },
    ));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });
    expect(screen.queryByTestId('companies-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('appends the next page when the sentinel scrolls into view', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies(
        [{ id: 1, name: 'Acme' }],
        { number: 0, totalPages: 2, totalElements: 21 },
      ))
      .mockResolvedValueOnce(pagedCompanies(
        [{ id: 2, name: 'Globex' }],
        { number: 1, totalPages: 2, totalElements: 21 },
      ));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    triggerLastIntersection(true);

    expect(await screen.findByRole('link', { name: 'Globex' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Acme' })).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[1][0])).toContain('page=1');
    expect(screen.queryByTestId('companies-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('does not double-fire fetchNextPage while a fetch is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies(
        [{ id: 1, name: 'Acme' }],
        { number: 0, totalPages: 3, totalElements: 50 },
      ))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    triggerLastIntersection(true);
    triggerLastIntersection(true);
    triggerLastIntersection(true);

    await waitFor(() => expect(fetchMock.mock.calls.length).toBe(2));
    expect(fetchMock.mock.calls.length).toBe(2);
  });

  it('ignores intersection events when the sentinel is not visible', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies(
      [{ id: 1, name: 'Acme' }],
      { number: 0, totalPages: 3, totalElements: 50 },
    ));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    triggerLastIntersection(false);

    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock.mock.calls.length).toBe(1);
  });

  it('refetches with the debounced search query once at least 2 characters are typed', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'ac' } });

    await waitFor(() => {
      const called = fetchMock.mock.calls.some(([url]) => String(url).includes('q=ac'));
      expect(called).toBe(true);
    });
  });

  it('does not fire a search when the input has fewer than 2 characters', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });
    const initialCalls = fetchMock.mock.calls.length;

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'a' } });

    await new Promise((r) => setTimeout(r, 350));
    expect(fetchMock.mock.calls.length).toBe(initialCalls);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q='))).toBe(false);
  });

  it('keeps the active filter when backspacing from 2 chars down to 1', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    const input = screen.getByLabelText(/^search$/i);
    fireEvent.change(input, { target: { value: 'ac' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q=ac'))).toBe(true);
    });
    const callsAfterSearch = fetchMock.mock.calls.length;

    fireEvent.change(input, { target: { value: 'a' } });
    await new Promise((r) => setTimeout(r, 350));
    expect(fetchMock.mock.calls.length).toBe(callsAfterSearch);
  });

  it('clears the filter when the input is fully emptied', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }, { id: 2, name: 'Globex' }]));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    const input = screen.getByLabelText(/^search$/i);
    fireEvent.change(input, { target: { value: 'ac' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q=ac'))).toBe(true);
    });

    fireEvent.change(input, { target: { value: '' } });
    await waitFor(() => {
      const last = fetchMock.mock.calls.at(-1)?.[0] as string | undefined;
      expect(last && !last.includes('q=')).toBe(true);
    });
  });

  it('opens a modal to create a new company and saves it', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([]))
      .mockResolvedValueOnce(jsonResponse(201, {
        id: 1, name: 'Acme',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedCompanies([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByText(/no companies yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/new company/i)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ name: 'Acme' }));
    expect(await screen.findByRole('link', { name: 'Acme' })).toBeInTheDocument();
  });

  it('opens an edit modal pre-filled with the row name and updates via PUT', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 5, name: 'Old' }]))
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, name: 'New',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedCompanies([{ id: 5, name: 'New' }]));
    renderList();
    await screen.findByRole('link', { name: 'Old' });

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    const nameInput = within(dialog).getByLabelText(/^name$/i) as HTMLInputElement;
    expect(nameInput.value).toBe('Old');

    fireEvent.change(nameInput, { target: { value: 'New' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/companies/5');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'New' })).toBeInTheDocument();
    });
  });

  it('shows the API error inside the form modal when create fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([]))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'company name already taken' }));
    renderList();
    await screen.findByText(/no companies yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/company name already taken/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows "Saving…" on the form modal while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText(/no companies yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('cancel button closes the form modal without calling the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies([]));
    renderList();
    await screen.findByText(/no companies yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls).toHaveLength(1);
  });

  it('opens a confirmation modal and deletes the company on confirm', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 5, name: 'Acme' }]))
      .mockResolvedValueOnce(noContentResponse())
      .mockResolvedValueOnce(pagedCompanies([]));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/delete company/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Acme/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/companies/5');
    expect(await screen.findByText(/no companies yet/i)).toBeInTheDocument();
  });

  it('cancel on the delete modal closes it without calling the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedCompanies([{ id: 5, name: 'Acme' }]));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('shows "Deleting…" on the delete button while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 5, name: 'Acme' }]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('shows the API error inside the delete modal when delete fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 5, name: 'Acme' }]))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'company has dependents' }));
    renderList();
    await screen.findByRole('link', { name: 'Acme' });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByText(/company has dependents/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
