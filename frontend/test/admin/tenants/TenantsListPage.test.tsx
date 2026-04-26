import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import TenantsListPage from '../../../src/admin/tenants/TenantsListPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../../test-utils';
import { resetIntersectionObservers, triggerLastIntersection } from '../../test-setup';

const fetchMock = vi.fn();

function pagedTenants(
  content: { id: number; name: string; userCount?: number; contactCount?: number; companyCount?: number }[],
  opts: { number?: number; totalPages?: number; totalElements?: number } = {},
) {
  return jsonResponse(200, {
    content: content.map((t) => ({
      id: t.id, name: t.name,
      userCount: t.userCount ?? 0,
      contactCount: t.contactCount ?? 0,
      companyCount: t.companyCount ?? 0,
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
      <Route path="/admin/tenants" element={<TenantsListPage />} />
    </Routes>,
    '/admin/tenants',
  );
}

describe('TenantsListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    resetIntersectionObservers();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/admin/tenants', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders tenants returned from the API as plain text (no link)', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenants([
      { id: 1, name: 'Acme' },
      { id: 2, name: 'Globex' },
    ]));
    renderList();
    expect(await screen.findByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Globex')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Acme' })).not.toBeInTheDocument();
  });

  it('shows an error alert when the list query fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'boom' }));
    renderList();
    expect(await screen.findByText(/boom/i)).toBeInTheDocument();
  });

  it('shows the empty-state message when no tenants are returned', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenants([]));
    renderList();
    expect(await screen.findByText(/no tenants yet/i)).toBeInTheDocument();
  });

  it('refetches with the debounced search query once at least 2 characters are typed', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByText('Acme');

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'ac' } });

    await waitFor(() => {
      const called = fetchMock.mock.calls.some(([url]) => String(url).includes('q=ac'));
      expect(called).toBe(true);
    });
  });

  it('does not fire a search when the input has fewer than 2 characters', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByText('Acme');
    const initialCalls = fetchMock.mock.calls.length;

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'a' } });

    await new Promise((r) => setTimeout(r, 350));
    expect(fetchMock.mock.calls.length).toBe(initialCalls);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q='))).toBe(false);
  });

  it('keeps the active filter when backspacing from 2 chars down to 1', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByText('Acme');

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
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }, { id: 2, name: 'Globex' }]));
    renderList();
    await screen.findByText('Acme');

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

  it('loads the first page with size=20 sorted by name asc and shows the scroll sentinel when more pages exist', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenants(
      [{ id: 1, name: 'Acme' }],
      { number: 0, totalPages: 3, totalElements: 50 },
    ));
    renderList();
    await screen.findByText('Acme');

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('page=0');
    expect(url).toContain('size=20');
    expect(url).toContain('sort=name%2Casc');
    expect(screen.getByTestId('tenants-scroll-sentinel')).toBeInTheDocument();
    expect(screen.getByText(/scroll for more/i)).toBeInTheDocument();
  });

  it('renders the user/contact/company count cells from the API response', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenants([
      { id: 1, name: 'Acme', userCount: 3, contactCount: 12, companyCount: 4 },
    ]));
    renderList();
    await screen.findByText('Acme');
    const row = screen.getByText('Acme').closest('tr')!;
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(within(row).getByText('12')).toBeInTheDocument();
    expect(within(row).getByText('4')).toBeInTheDocument();
  });

  it('switches sort to the userCount column on header click and resets to asc', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme', userCount: 3 }]))
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme', userCount: 3 }]));
    renderList();
    await screen.findByText('Acme');

    fireEvent.click(screen.getByRole('button', { name: /^users/i }));

    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=userCount%2Casc');
    });
    await screen.findByText('Acme');
    expect(screen.getByRole('columnheader', { name: /^users/i })).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByRole('columnheader', { name: /^name/i })).toHaveAttribute('aria-sort', 'none');
  });

  it('toggles userCount sort between asc and desc on repeated header clicks', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme', userCount: 3 }]))
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme', userCount: 3 }]))
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme', userCount: 3 }]));
    renderList();
    await screen.findByText('Acme');

    fireEvent.click(screen.getByRole('button', { name: /^users/i }));
    await waitFor(() => {
      expect(String(fetchMock.mock.calls.at(-1)?.[0] ?? '')).toContain('sort=userCount%2Casc');
    });
    await screen.findByText('Acme');

    fireEvent.click(screen.getByRole('button', { name: /^users/i }));
    await waitFor(() => {
      expect(String(fetchMock.mock.calls.at(-1)?.[0] ?? '')).toContain('sort=userCount%2Cdesc');
    });
  });

  it('toggles name sort between asc and desc when the column header is clicked', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]))
      .mockResolvedValueOnce(pagedTenants([{ id: 2, name: 'Zeta' }]))
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByText('Acme');

    expect(screen.getByRole('columnheader', { name: /^name/i })).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(screen.getByRole('button', { name: /^name/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=name%2Cdesc');
    });
    await screen.findByText('Zeta');
    expect(screen.getByRole('columnheader', { name: /^name/i })).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(screen.getByRole('button', { name: /^name/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=name%2Casc');
    });
    await screen.findByText('Acme');
    expect(screen.getByRole('columnheader', { name: /^name/i })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('does NOT show the scroll sentinel on a single-page result', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenants(
      [{ id: 1, name: 'Acme' }],
      { number: 0, totalPages: 1 },
    ));
    renderList();
    await screen.findByText('Acme');
    expect(screen.queryByTestId('tenants-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('appends the next page when the sentinel scrolls into view', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants(
        [{ id: 1, name: 'Acme' }],
        { number: 0, totalPages: 2, totalElements: 21 },
      ))
      .mockResolvedValueOnce(pagedTenants(
        [{ id: 2, name: 'Globex' }],
        { number: 1, totalPages: 2, totalElements: 21 },
      ));
    renderList();
    await screen.findByText('Acme');

    triggerLastIntersection(true);

    expect(await screen.findByText('Globex')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[1][0])).toContain('page=1');
    expect(screen.queryByTestId('tenants-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('does not double-fire fetchNextPage while a fetch is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants(
        [{ id: 1, name: 'Acme' }],
        { number: 0, totalPages: 3, totalElements: 50 },
      ))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText('Acme');

    triggerLastIntersection(true);
    triggerLastIntersection(true);
    triggerLastIntersection(true);

    await waitFor(() => expect(fetchMock.mock.calls.length).toBe(2));
    expect(fetchMock.mock.calls.length).toBe(2);
  });

  it('ignores intersection events when the sentinel is not visible', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenants(
      [{ id: 1, name: 'Acme' }],
      { number: 0, totalPages: 3, totalElements: 50 },
    ));
    renderList();
    await screen.findByText('Acme');

    triggerLastIntersection(false);

    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock.mock.calls.length).toBe(1);
  });

  it('opens a modal to create a new tenant and saves it', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([]))
      .mockResolvedValueOnce(jsonResponse(201, {
        id: 1, name: 'Acme',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedTenants([{ id: 1, name: 'Acme' }]));
    renderList();
    await screen.findByText(/no tenants yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/new tenant/i)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ name: 'Acme' }));
    expect(await screen.findByText('Acme')).toBeInTheDocument();
  });

  it('opens an edit modal pre-filled with the row name and updates via PUT', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([{ id: 5, name: 'Old' }]))
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, name: 'New',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedTenants([{ id: 5, name: 'New' }]));
    renderList();
    await screen.findByText('Old');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    const nameInput = within(dialog).getByLabelText(/^name$/i) as HTMLInputElement;
    expect(nameInput.value).toBe('Old');

    fireEvent.change(nameInput, { target: { value: 'New' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/tenants/5');
    await waitFor(() => {
      const cell = screen.getByRole('cell', { name: 'New' });
      expect(cell).toBeInTheDocument();
    });
  });

  it('shows the API error inside the form modal when create fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([]))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'tenant name already taken' }));
    renderList();
    await screen.findByText(/no tenants yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/tenant name already taken/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows "Saving…" on the form modal while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText(/no tenants yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('cancel button closes the form modal without calling the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenants([]));
    renderList();
    await screen.findByText(/no tenants yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls).toHaveLength(1);
  });

  it('opens a confirmation modal and deletes the tenant on confirm', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([{ id: 5, name: 'Acme' }]))
      .mockResolvedValueOnce(noContentResponse())
      .mockResolvedValueOnce(pagedTenants([]));
    renderList();
    await screen.findByText('Acme');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/delete tenant/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Acme/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/tenants/5');
    expect(await screen.findByText(/no tenants yet/i)).toBeInTheDocument();
  });

  it('cancel on the delete modal closes it without calling the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenants([{ id: 5, name: 'Acme' }]));
    renderList();
    await screen.findByText('Acme');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('shows "Deleting…" on the delete button while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([{ id: 5, name: 'Acme' }]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText('Acme');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('shows the API error inside the delete modal when delete fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenants([{ id: 5, name: 'Acme' }]))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'tenant has dependents' }));
    renderList();
    await screen.findByText('Acme');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByText(/tenant has dependents/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
