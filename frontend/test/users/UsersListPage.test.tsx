import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import UsersListPage from '../../src/users/UsersListPage';
import { writeSession } from '../../src/auth/session';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';
import { resetIntersectionObservers, triggerLastIntersection } from '../test-setup';

const fetchMock = vi.fn();

const currentSession = {
  token: 't', expiresAt: new Date(Date.now() + 60_000).toISOString(),
  userId: 1, tenantId: 1, email: 'me@x.test', firstName: 'Me', lastName: 'X', roles: ['Admin'],
};

function pagedTenantUsers(
  content: { id: number; email: string; firstName?: string; lastName?: string }[],
  opts: { number?: number; totalPages?: number; totalElements?: number } = {},
) {
  return jsonResponse(200, {
    content: content.map((u) => ({
      id: u.id, email: u.email,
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

function renderList() {
  return renderWithProviders(
    <Routes>
      <Route path="/users" element={<UsersListPage />} />
    </Routes>,
    '/users',
  );
}

describe('UsersListPage (tenant)', () => {
  beforeEach(() => {
    localStorage.clear();
    writeSession(currentSession);
    resetIntersectionObservers();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/users', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders users returned from the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers([
      { id: 1, email: 'me@x.test' },
      { id: 2, email: 'other@x.test' },
    ]));
    renderList();
    expect(await screen.findByText('me@x.test')).toBeInTheDocument();
    expect(screen.getByText('other@x.test')).toBeInTheDocument();
  });

  it('hits the tenant-scoped users endpoint', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('/api/v1/tenant/users');
    expect(url).toContain('page=0');
    expect(url).toContain('size=20');
    expect(url).toContain('sort=email%2Casc');
  });

  it('shows an error alert when the list query fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'boom' }));
    renderList();
    expect(await screen.findByText(/boom/i)).toBeInTheDocument();
  });

  it('shows the empty-state message when no users are returned', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers([]));
    renderList();
    expect(await screen.findByText(/no users yet/i)).toBeInTheDocument();
  });

  it('refetches with the debounced search query once at least 2 characters are typed', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]))
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'fr' } });

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q=fr'))).toBe(true);
    });
  });

  it('does not fire a search when the input has fewer than 2 characters', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');
    const initialCalls = fetchMock.mock.calls.length;

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'f' } });

    await new Promise((r) => setTimeout(r, 350));
    expect(fetchMock.mock.calls.length).toBe(initialCalls);
  });

  it('keeps the active filter when backspacing from 2 chars down to 1', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]))
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');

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
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]))
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]))
      .mockResolvedValueOnce(pagedTenantUsers([
        { id: 2, email: 'a@x.test' }, { id: 3, email: 'b@x.test' },
      ]));
    renderList();
    await screen.findByText('a@x.test');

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

  it('toggles email sort between asc and desc when the column header is clicked', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]))
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 3, email: 'z@x.test' }]))
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');

    expect(screen.getByRole('columnheader', { name: /^email/i })).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(screen.getByRole('button', { name: /^email/i }));
    await waitFor(() => {
      expect(String(fetchMock.mock.calls.at(-1)?.[0] ?? '')).toContain('sort=email%2Cdesc');
    });
    await screen.findByText('z@x.test');
    expect(screen.getByRole('columnheader', { name: /^email/i })).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(screen.getByRole('button', { name: /^email/i }));
    await waitFor(() => {
      expect(String(fetchMock.mock.calls.at(-1)?.[0] ?? '')).toContain('sort=email%2Casc');
    });
    await screen.findByText('a@x.test');
    expect(screen.getByRole('columnheader', { name: /^email/i })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('does NOT show the scroll sentinel on a single-page result', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers(
      [{ id: 2, email: 'a@x.test' }],
      { number: 0, totalPages: 1 },
    ));
    renderList();
    await screen.findByText('a@x.test');
    expect(screen.queryByTestId('tenant-users-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('appends the next page when the sentinel scrolls into view', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers(
        [{ id: 2, email: 'a@x.test' }],
        { number: 0, totalPages: 2, totalElements: 21 },
      ))
      .mockResolvedValueOnce(pagedTenantUsers(
        [{ id: 3, email: 'b@x.test' }],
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
      .mockResolvedValueOnce(pagedTenantUsers(
        [{ id: 2, email: 'a@x.test' }],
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
    fetchMock.mockResolvedValueOnce(pagedTenantUsers(
      [{ id: 2, email: 'a@x.test' }],
      { number: 0, totalPages: 3, totalElements: 50 },
    ));
    renderList();
    await screen.findByText('a@x.test');

    triggerLastIntersection(false);

    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock.mock.calls.length).toBe(1);
  });

  it('disables the delete button for the currently logged-in user', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers([
      { id: 1, email: 'me@x.test' },
      { id: 2, email: 'other@x.test' },
    ]));
    renderList();
    await screen.findByText('me@x.test');

    const rows = screen.getAllByRole('row');
    const meRow = rows.find((r) => within(r).queryByText('me@x.test'));
    const otherRow = rows.find((r) => within(r).queryByText('other@x.test'));
    expect(within(meRow!).getByRole('button', { name: /delete/i })).toBeDisabled();
    expect(within(otherRow!).getByRole('button', { name: /delete/i })).not.toBeDisabled();
  });

  it('opens a modal to create a new user and saves it', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([]))
      .mockResolvedValueOnce(jsonResponse(201, {
        id: 2, email: 'new@x.test', firstName: 'Newt', lastName: 'Tester',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 2, email: 'new@x.test', firstName: 'Newt', lastName: 'Tester' }]));
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/new user/i)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'Newt' } });
    fireEvent.change(within(dialog).getByLabelText(/^last name$/i), { target: { value: 'Tester' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'new@x.test' } });
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const post = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/tenant/users' && init?.method === 'POST');
    expect(post).toBeDefined();
    expect(JSON.parse(post![1].body as string)).toEqual({
      email: 'new@x.test', password: 'hunter2hunter2',
      firstName: 'Newt', lastName: 'Tester',
    });
    expect(await screen.findByText('new@x.test')).toBeInTheDocument();
  });

  it('blocks create when the password confirmation does not match', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers([]));
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'a@x.test' } });
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'different1234567' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/passwords do not match/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('opens an edit modal pre-filled with the row email and updates via PUT', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'old@x.test', firstName: 'Old', lastName: 'Tester' }]))
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, email: 'new@x.test', firstName: 'Old', lastName: 'Tester',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'new@x.test', firstName: 'Old', lastName: 'Tester' }]));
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
      String(url) === '/api/v1/tenant/users/5' && init?.method === 'PUT');
    expect(put).toBeDefined();
    const body = JSON.parse(put![1].body as string);
    expect(body).toEqual({ email: 'new@x.test', firstName: 'Old', lastName: 'Tester' });
    await waitFor(() => expect(screen.getByRole('cell', { name: 'new@x.test' })).toBeInTheDocument());
  });

  it('sends the new password on edit when the field is non-empty', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'a@x.test' }]))
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, email: 'a@x.test',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'newpassword123' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'newpassword123' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const put = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/tenant/users/5' && init?.method === 'PUT');
    const body = JSON.parse(put![1].body as string);
    expect(body).toEqual({ email: 'a@x.test', firstName: 'Test', lastName: 'User', password: 'newpassword123' });
  });

  it('blocks edit when the new password is too short', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'a@x.test' }]));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'abc' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
  });

  it('shows the API error inside the edit modal when update fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'a@x.test' }]))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'email already taken' }));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'taken@x.test' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/email already taken/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows "Saving…" on the edit modal while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'a@x.test' }]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByRole('button', { name: /saving…/i })).toBeDisabled();
  });

  it('shows the API error inside the form modal when create fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([]))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'email already taken' }));
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'A' } });
    fireEvent.change(within(dialog).getByLabelText(/^last name$/i), { target: { value: 'B' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'a@x.test' } });
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/email already taken/i)).toBeInTheDocument();
  });

  it('shows "Saving…" on the form modal while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText(/no users yet/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'A' } });
    fireEvent.change(within(dialog).getByLabelText(/^last name$/i), { target: { value: 'B' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'a@x.test' } });
    fireEvent.change(within(dialog).getByLabelText(/^password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.change(within(dialog).getByLabelText(/^confirm password$/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByRole('button', { name: /saving…/i })).toBeDisabled();
  });

  it('cancel button closes the form modal without calling the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers([]));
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
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'a@x.test' }]))
      .mockResolvedValueOnce(noContentResponse())
      .mockResolvedValueOnce(pagedTenantUsers([]));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/delete user/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const del = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/tenant/users/5' && init?.method === 'DELETE');
    expect(del).toBeDefined();
    expect(await screen.findByText(/no users yet/i)).toBeInTheDocument();
  });

  it('cancel on the delete modal closes it without calling the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'a@x.test' }]));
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
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'a@x.test' }]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByRole('button', { name: /deleting…/i })).toBeDisabled();
  });

  it('shows the API error inside the delete modal when delete fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedTenantUsers([{ id: 5, email: 'a@x.test' }]))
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
