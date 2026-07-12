import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import UsersListPage from '../../../src/admin/users/UsersListPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../../test-utils';
import { resetIntersectionObservers, triggerLastIntersection } from '../../test-setup';

const fetchMock = vi.fn();

function pagedUsers(
  content: { id: number; tenantId: number; tenantName?: string; email: string; firstName?: string; lastName?: string }[],
  opts: { number?: number; totalPages?: number; totalElements?: number } = {},
) {
  return jsonResponse(200, {
    content: content.map((u) => ({
      id: u.id, tenantId: u.tenantId, tenantName: u.tenantName ?? 'Acme', email: u.email,
      firstName: u.firstName ?? 'Test', lastName: u.lastName ?? 'User',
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

function tenantsLookup(content: { id: number; name: string }[] = [{ id: 1, name: 'Acme' }]) {
  return jsonResponse(200, {
    content: content.map((t) => ({
      id: t.id, name: t.name,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 200, number: 0, totalElements: content.length, totalPages: 1 },
  });
}

function renderList() {
  return renderWithProviders(
    <Routes>
      <Route path="/admin/users" element={<UsersListPage />} />
    </Routes>,
    '/admin/users',
  );
}

describe('UsersListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    resetIntersectionObservers();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/admin/users', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders users returned from the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedUsers([
      { id: 1, tenantId: 1, email: 'fred@aol.com' },
      { id: 2, tenantId: 1, email: 'admin@example.com' },
    ]));
    renderList();
    expect(await screen.findByText('fred@aol.com')).toBeInTheDocument();
    expect(screen.getByText('admin@example.com')).toBeInTheDocument();
  });

  it('shows an error alert when the list query fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'boom' }));
    renderList();
    expect(await screen.findByText(/boom/i)).toBeInTheDocument();
  });

  it('shows the empty-state message when no users are returned', async () => {
    fetchMock.mockResolvedValueOnce(pagedUsers([]));
    renderList();
    expect(await screen.findByText(/no users yet/i)).toBeInTheDocument();
  });

  it('refetches with the debounced search query once at least 2 characters are typed', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'fred@aol.com' }]))
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'fred@aol.com' }]));
    renderList();
    await screen.findByText('fred@aol.com');

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'fr' } });

    await waitFor(() => {
      const called = fetchMock.mock.calls.some(([url]) => String(url).includes('q=fr'));
      expect(called).toBe(true);
    });
  });

  it('does not fire a search when the input has fewer than 2 characters', async () => {
    fetchMock.mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'fred@aol.com' }]));
    renderList();
    await screen.findByText('fred@aol.com');
    const initialCalls = fetchMock.mock.calls.length;

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'f' } });

    await new Promise((r) => setTimeout(r, 350));
    expect(fetchMock.mock.calls.length).toBe(initialCalls);
  });

  it('keeps the active filter when backspacing from 2 chars down to 1', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'fred@aol.com' }]))
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'fred@aol.com' }]));
    renderList();
    await screen.findByText('fred@aol.com');

    const input = screen.getByLabelText(/^search$/i);
    fireEvent.change(input, { target: { value: 'fr' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q=fr'))).toBe(true);
    });
    const callsAfterSearch = fetchMock.mock.calls.length;

    fireEvent.change(input, { target: { value: 'f' } });
    await new Promise((r) => setTimeout(r, 350));
    expect(fetchMock.mock.calls.length).toBe(callsAfterSearch);
  });

  it('clears the filter when the input is fully emptied', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'fred@aol.com' }]))
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'fred@aol.com' }]))
      .mockResolvedValueOnce(pagedUsers([
        { id: 1, tenantId: 1, email: 'fred@aol.com' },
        { id: 2, tenantId: 1, email: 'admin@example.com' },
      ]));
    renderList();
    await screen.findByText('fred@aol.com');

    const input = screen.getByLabelText(/^search$/i);
    fireEvent.change(input, { target: { value: 'fr' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q=fr'))).toBe(true);
    });

    fireEvent.change(input, { target: { value: '' } });
    await waitFor(() => {
      const last = fetchMock.mock.calls.at(-1)?.[0] as string | undefined;
      expect(last && !last.includes('q=')).toBe(true);
    });
  });

  it('loads the first page with size=20 sorted by email asc and shows the scroll sentinel when more pages exist', async () => {
    fetchMock.mockResolvedValueOnce(pagedUsers(
      [{ id: 1, tenantId: 1, email: 'fred@aol.com' }],
      { number: 0, totalPages: 3, totalElements: 50 },
    ));
    renderList();
    await screen.findByText('fred@aol.com');

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('page=0');
    expect(url).toContain('size=20');
    expect(url).toContain('sort=email%2Casc');
    expect(screen.getByTestId('users-scroll-sentinel')).toBeInTheDocument();
    expect(screen.getByText(/scroll for more/i)).toBeInTheDocument();
  });

  it('toggles email sort between asc and desc when the column header is clicked', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'a@x.test' }]))
      .mockResolvedValueOnce(pagedUsers([{ id: 2, tenantId: 1, email: 'z@x.test' }]))
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');

    expect(screen.getByRole('columnheader', { name: /^email/i })).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(screen.getByRole('button', { name: /^email/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=email%2Cdesc');
    });
    await screen.findByText('z@x.test');
    expect(screen.getByRole('columnheader', { name: /^email/i })).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(screen.getByRole('button', { name: /^email/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=email%2Casc');
    });
    await screen.findByText('a@x.test');
    expect(screen.getByRole('columnheader', { name: /^email/i })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('does NOT show the scroll sentinel on a single-page result', async () => {
    fetchMock.mockResolvedValueOnce(pagedUsers(
      [{ id: 1, tenantId: 1, email: 'fred@aol.com' }],
      { number: 0, totalPages: 1 },
    ));
    renderList();
    await screen.findByText('fred@aol.com');
    expect(screen.queryByTestId('users-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('appends the next page when the sentinel scrolls into view', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers(
        [{ id: 1, tenantId: 1, email: 'a@x.test' }],
        { number: 0, totalPages: 2, totalElements: 21 },
      ))
      .mockResolvedValueOnce(pagedUsers(
        [{ id: 2, tenantId: 1, email: 'b@x.test' }],
        { number: 1, totalPages: 2, totalElements: 21 },
      ));
    renderList();
    await screen.findByText('a@x.test');

    triggerLastIntersection(true);

    expect(await screen.findByText('b@x.test')).toBeInTheDocument();
    expect(screen.getByText('a@x.test')).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[1][0])).toContain('page=1');
  });

  it('does not double-fire fetchNextPage while a fetch is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers(
        [{ id: 1, tenantId: 1, email: 'a@x.test' }],
        { number: 0, totalPages: 3, totalElements: 50 },
      ))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText('a@x.test');

    triggerLastIntersection(true);
    triggerLastIntersection(true);
    triggerLastIntersection(true);

    await waitFor(() => expect(fetchMock.mock.calls.length).toBe(2));
    expect(fetchMock.mock.calls.length).toBe(2);
  });

  it('ignores intersection events when the sentinel is not visible', async () => {
    fetchMock.mockResolvedValueOnce(pagedUsers(
      [{ id: 1, tenantId: 1, email: 'a@x.test' }],
      { number: 0, totalPages: 3, totalElements: 50 },
    ));
    renderList();
    await screen.findByText('a@x.test');

    triggerLastIntersection(false);

    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock.mock.calls.length).toBe(1);
  });

  it('opens a modal to create a new user and saves it', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([]))
      .mockResolvedValueOnce(tenantsLookup())
      .mockResolvedValueOnce(jsonResponse(201, {
        id: 1, tenantId: 1, email: 'new@x.test',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'new@x.test' }]));
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/new user/i)).toBeInTheDocument();
    const tenantInput = within(dialog).getByPlaceholderText(/search tenants/i);
    fireEvent.focus(tenantInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'Newt' } });
    fireEvent.change(within(dialog).getByLabelText(/^last name$/i), { target: { value: 'Tester' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'new@x.test' } });
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const post = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/users' && init?.method === 'POST');
    expect(post).toBeDefined();
    expect(JSON.parse(post![1].body as string)).toEqual({
      tenantId: 1, email: 'new@x.test', password: 'hunter2hunter2',
      firstName: 'Newt', lastName: 'Tester',
    });
    expect(await screen.findByText('new@x.test')).toBeInTheDocument();
  });

  it('opens an edit modal pre-filled with the row email and updates via PUT', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'old@x.test' }]))
      .mockResolvedValueOnce(tenantsLookup())
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, tenantId: 1, email: 'new@x.test',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'new@x.test' }]));
    renderList();
    await screen.findByText('old@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    const emailInput = within(dialog).getByLabelText(/^email$/i) as HTMLInputElement;
    expect(emailInput.value).toBe('old@x.test');

    fireEvent.change(emailInput, { target: { value: 'new@x.test' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const put = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/users/5' && init?.method === 'PUT');
    expect(put).toBeDefined();
    const body = JSON.parse(put![1].body as string);
    expect(body).toEqual({ tenantId: 1, email: 'new@x.test', firstName: 'Test', lastName: 'User' });
    await waitFor(() => expect(screen.getByRole('cell', { name: 'new@x.test' })).toBeInTheDocument());
  });

  it('sends the new password on edit when the field is non-empty', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'a@x.test' }]))
      .mockResolvedValueOnce(tenantsLookup())
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, tenantId: 1, email: 'a@x.test',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'newpassword123' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'newpassword123' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const put = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/users/5' && init?.method === 'PUT');
    const body = JSON.parse(put![1].body as string);
    expect(body.password).toBe('newpassword123');
    expect(body.firstName).toBe('Test');
    expect(body.lastName).toBe('User');
  });

  it('blocks create when the password confirmation does not match', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([]))
      .mockResolvedValueOnce(tenantsLookup());
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const tenantInput = within(dialog).getByPlaceholderText(/search tenants/i);
    fireEvent.focus(tenantInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'a@x.test' } });
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'different' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/passwords do not match/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('blocks edit when the new password is too short', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'a@x.test' }]))
      .mockResolvedValueOnce(tenantsLookup());
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'abc' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
  });

  it('refetches the user list with tenantId when a tenant is picked from the page filter', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([
        { id: 1, tenantId: 1, email: 'a@x.test' },
        { id: 2, tenantId: 2, email: 'b@x.test' },
      ]))
      .mockResolvedValueOnce(tenantsLookup([{ id: 1, name: 'Acme' }, { id: 2, name: 'Globex' }]))
      .mockResolvedValueOnce(pagedUsers([{ id: 1, tenantId: 1, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');

    const filterInput = screen.getByPlaceholderText(/filter by tenant/i);
    fireEvent.focus(filterInput);
    fireEvent.click(await screen.findByRole('option', { name: 'Acme' }));

    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('tenantId=1');
    });

    fireEvent.change(filterInput, { target: { value: '' } });
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).not.toContain('tenantId=');
    });
  });

  it('clears the typeahead selection back to no tenant when the user removes it', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([]))
      .mockResolvedValueOnce(tenantsLookup());
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const tenantInput = within(dialog).getByPlaceholderText(/search tenants/i);
    fireEvent.focus(tenantInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    expect((tenantInput as HTMLInputElement).value).toBe('Acme');

    fireEvent.change(tenantInput, { target: { value: '' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'a@x.test' } });
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/pick a tenant/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('shows the API error inside the edit modal when update fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'a@x.test' }]))
      .mockResolvedValueOnce(tenantsLookup())
      .mockResolvedValueOnce(jsonResponse(409, { message: 'email already taken' }));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'dup@x.test' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/email already taken/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows "Saving…" on the edit modal while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'a@x.test' }]))
      .mockResolvedValueOnce(tenantsLookup())
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('shows the API error inside the form modal when create fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([]))
      .mockResolvedValueOnce(tenantsLookup())
      .mockResolvedValueOnce(jsonResponse(409, { message: 'email already taken' }));
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const tenantInput = within(dialog).getByPlaceholderText(/search tenants/i);
    fireEvent.focus(tenantInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'A' } });
    fireEvent.change(within(dialog).getByLabelText(/^last name$/i), { target: { value: 'B' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'dup@x.test' } });
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/email already taken/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows "Saving…" on the form modal while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([]))
      .mockResolvedValueOnce(tenantsLookup())
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const tenantInput = within(dialog).getByPlaceholderText(/search tenants/i);
    fireEvent.focus(tenantInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'A' } });
    fireEvent.change(within(dialog).getByLabelText(/^last name$/i), { target: { value: 'B' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'a@x.test' } });
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('cancel button closes the form modal without calling the API', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([]))
      .mockResolvedValueOnce(tenantsLookup());
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('opens a confirmation modal and deletes the user on confirm', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'doomed@x.test' }]))
      .mockResolvedValueOnce(noContentResponse())
      .mockResolvedValueOnce(pagedUsers([]));
    renderList();
    await screen.findByText('doomed@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/delete user/i)).toBeInTheDocument();
    expect(within(dialog).getByText('doomed@x.test')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const del = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/users/5' && init?.method === 'DELETE');
    expect(del).toBeDefined();
    expect(await screen.findByText(/no users yet/i)).toBeInTheDocument();
  });

  it('cancel on the delete modal closes it without calling the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('shows "Deleting…" on the delete button while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'a@x.test' }]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('shows the API error inside the delete modal when delete fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedUsers([{ id: 5, tenantId: 1, email: 'a@x.test' }]))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'user has dependents' }));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByText(/user has dependents/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
