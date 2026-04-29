import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FollowupsListPage from '../../src/followups/FollowupsListPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';
import { resetIntersectionObservers, triggerLastIntersection } from '../test-setup';

const fetchMock = vi.fn();

interface RowInput {
  id: number;
  contactId?: number;
  followupTypeId?: number;
  completed?: boolean;
  notes?: string | null;
  whenAt?: string;
}

function pagedFollowups(content: RowInput[], opts: { number?: number; totalPages?: number; totalElements?: number } = {}) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id,
      userId: 1,
      contactId: c.contactId ?? 1,
      followupTypeId: c.followupTypeId ?? 1,
      completed: c.completed ?? false,
      notes: c.notes === undefined ? null : c.notes,
      whenAt: c.whenAt ?? '2026-05-01T15:00:00Z',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: {
      size: 20,
      number: opts.number ?? 0,
      totalElements: opts.totalElements ?? content.length,
      totalPages: opts.totalPages ?? 1,
    },
  });
}

function pagedContacts(content: { id: number; firstName: string; lastName?: string }[]) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, companyId: 1, firstName: c.firstName,
      lastName: c.lastName ?? null, email: null,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 200, number: 0, totalElements: content.length, totalPages: 1 },
  });
}

function followupTypes(content: { id: number; name: string }[] = [
  { id: 1, name: 'call' }, { id: 2, name: 'text' }, { id: 3, name: 'email' },
]) {
  return jsonResponse(200, content);
}

function renderList() {
  return renderWithProviders(
    <Routes><Route path="/followups" element={<FollowupsListPage />} /></Routes>,
    '/followups',
  );
}

describe('FollowupsListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    resetIntersectionObservers();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/followups', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  function defaultMocks() {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) {
        return Promise.resolve(pagedFollowups([
          { id: 9, contactId: 1, followupTypeId: 1, notes: 'leave a message', whenAt: '2026-05-01T15:00:00Z' },
        ]));
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', lastName: 'L' }]));
      return Promise.resolve(jsonResponse(404, {}));
    });
  }

  it('renders followup rows joined with contact name and type name', async () => {
    defaultMocks();
    renderList();
    expect(await screen.findByText('leave a message')).toBeInTheDocument();
    expect(await screen.findByRole('cell', { name: /ada l/i })).toBeInTheDocument();
    expect(await screen.findByRole('cell', { name: /^call$/i })).toBeInTheDocument();
  });

  it('shows the empty-state message when no followups are returned', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(pagedFollowups([]));
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([]));
    });
    renderList();
    expect(await screen.findByText(/no followups/i)).toBeInTheDocument();
  });

  it('falls back to #id when contact or type are not in the lookup', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) {
        return Promise.resolve(pagedFollowups([
          { id: 1, contactId: 555, followupTypeId: 999, notes: 'x', whenAt: '2026-05-01T15:00:00Z' },
        ]));
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes([]));
      return Promise.resolve(pagedContacts([]));
    });
    renderList();
    expect(await screen.findByRole('cell', { name: '#555' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '#999' })).toBeInTheDocument();
  });

  it('renders a dash for followups with no notes', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) {
        return Promise.resolve(pagedFollowups([
          { id: 1, contactId: 1, followupTypeId: 1, notes: null, whenAt: '2026-05-01T15:00:00Z' },
        ]));
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    expect(await screen.findByText('—')).toBeInTheDocument();
  });

  it('shows Done badge for completed followups and Pending for not', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) {
        return Promise.resolve(pagedFollowups([
          { id: 1, contactId: 1, followupTypeId: 1, completed: true, notes: 'a', whenAt: '2026-05-01T15:00:00Z' },
          { id: 2, contactId: 1, followupTypeId: 1, completed: false, notes: 'b', whenAt: '2026-05-02T15:00:00Z' },
        ]));
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

  it('shows the scroll sentinel when more pages exist and appends the next page', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) {
        if (String(url).includes('page=1')) {
          return Promise.resolve(pagedFollowups(
            [{ id: 2, contactId: 1, followupTypeId: 1, notes: 'second', whenAt: '2026-05-02T15:00:00Z' }],
            { number: 1, totalPages: 2, totalElements: 21 },
          ));
        }
        return Promise.resolve(pagedFollowups(
          [{ id: 1, contactId: 1, followupTypeId: 1, notes: 'first', whenAt: '2026-05-01T15:00:00Z' }],
          { number: 0, totalPages: 2, totalElements: 21 },
        ));
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText('first');
    expect(screen.getByTestId('followups-scroll-sentinel')).toBeInTheDocument();

    triggerLastIntersection(true);

    expect(await screen.findByText('second')).toBeInTheDocument();
    expect(screen.queryByTestId('followups-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('does not double-fire fetchNextPage while a fetch is in flight', async () => {
    let calls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) {
        calls++;
        if (calls === 1) {
          return Promise.resolve(pagedFollowups(
            [{ id: 1, contactId: 1, followupTypeId: 1, notes: 'a', whenAt: '2026-05-01T15:00:00Z' }],
            { number: 0, totalPages: 3, totalElements: 50 },
          ));
        }
        return new Promise(() => {});
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText('a');
    triggerLastIntersection(true);
    triggerLastIntersection(true);
    triggerLastIntersection(true);
    await waitFor(() => expect(calls).toBe(2));
    expect(calls).toBe(2);
  });

  it('ignores intersection events when the sentinel is not visible', async () => {
    let calls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) {
        calls++;
        return Promise.resolve(pagedFollowups(
          [{ id: 1, contactId: 1, followupTypeId: 1, notes: 'a', whenAt: '2026-05-01T15:00:00Z' }],
          { number: 0, totalPages: 3, totalElements: 50 },
        ));
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText('a');
    triggerLastIntersection(false);
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(1);
  });

  it('filters by selected contact via the typeahead picker', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(pagedFollowups([]));
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 7, firstName: 'Bea' }]));
    });
    renderList();
    await screen.findByText(/no followups/i);

    const filterInput = screen.getByPlaceholderText(/all contacts/i);
    fireEvent.focus(filterInput);
    fireEvent.click(await screen.findByRole('option', { name: /bea/i }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('contactId=7'))).toBe(true);
    });
  });

  it('shows error alert when the followups query fails', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(jsonResponse(500, { message: 'list boom' }));
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([]));
    });
    renderList();
    expect(await screen.findByText(/list boom/i)).toBeInTheDocument();
  });

  it('opens a modal to create a new followup and saves it', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url) === '/api/v1/followups') {
        return Promise.resolve(jsonResponse(201, {
          id: 9, userId: 1, contactId: 1, followupTypeId: 1,
          completed: false, notes: 'hello', whenAt: '2026-05-01T15:00:00Z',
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
        }));
      }
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(pagedFollowups([]));
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText(/no followups/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');

    const contactInput = within(dialog).getByPlaceholderText(/search contacts/i);
    fireEvent.focus(contactInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: /ada/i }));

    fireEvent.change(within(dialog).getByLabelText(/^type$/i), { target: { value: '1' } });
    fireEvent.change(within(dialog).getByLabelText(/^when$/i), { target: { value: '2026-05-01T10:00' } });
    fireEvent.change(within(dialog).getByLabelText(/^notes$/i), { target: { value: 'hello' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
    expect(String(postCall[0])).toBe('/api/v1/followups');
    const body = JSON.parse(String(postCall[1].body));
    expect(body.contactId).toBe(1);
    expect(body.followupTypeId).toBe(1);
    expect(body.notes).toBe('hello');
    expect(body.completed).toBe(false);
    expect(typeof body.whenAt).toBe('string');
    expect(body.whenAt.length).toBeGreaterThan(0);
  });

  it('shows validation errors when required fields are missing', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(pagedFollowups([]));
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText(/no followups/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/pick a contact/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/pick a type/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/date and time required/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('shows the API error inside the form modal when create fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return Promise.resolve(jsonResponse(409, { message: 'boom save' }));
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(pagedFollowups([]));
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText(/no followups/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.focus(within(dialog).getByPlaceholderText(/search contacts/i));
    fireEvent.click(await within(dialog).findByRole('option', { name: /ada/i }));
    fireEvent.change(within(dialog).getByLabelText(/^type$/i), { target: { value: '1' } });
    fireEvent.change(within(dialog).getByLabelText(/^when$/i), { target: { value: '2026-05-01T10:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/boom save/i)).toBeInTheDocument();
  });

  it('shows "Saving…" on the form modal while the mutation is in flight', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return new Promise(() => {});
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(pagedFollowups([]));
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText(/no followups/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.focus(within(dialog).getByPlaceholderText(/search contacts/i));
    fireEvent.click(await within(dialog).findByRole('option', { name: /ada/i }));
    fireEvent.change(within(dialog).getByLabelText(/^type$/i), { target: { value: '1' } });
    fireEvent.change(within(dialog).getByLabelText(/^when$/i), { target: { value: '2026-05-01T10:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('cancel button closes the form modal without calling the API', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(pagedFollowups([]));
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([]));
    });
    renderList();
    await screen.findByText(/no followups/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('opens an edit modal pre-filled with the row values and updates via PUT', async () => {
    let listResponse = pagedFollowups([
      { id: 9, contactId: 1, followupTypeId: 1, completed: false, notes: 'old', whenAt: '2026-05-01T15:00:00Z' },
    ]);
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        listResponse = pagedFollowups([
          { id: 9, contactId: 1, followupTypeId: 1, completed: true, notes: 'new', whenAt: '2026-05-01T15:00:00Z' },
        ]);
        return Promise.resolve(jsonResponse(200, {
          id: 9, userId: 1, contactId: 1, followupTypeId: 1,
          completed: true, notes: 'new', whenAt: '2026-05-01T15:00:00Z',
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-02T00:00:00Z',
        }));
      }
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(listResponse.clone());
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText('old');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByLabelText(/^notes$/i) as HTMLTextAreaElement).value).toBe('old');
    expect((within(dialog).getByLabelText(/^type$/i) as HTMLSelectElement).value).toBe('1');

    fireEvent.change(within(dialog).getByLabelText(/^notes$/i), { target: { value: 'new' } });
    fireEvent.click(within(dialog).getByLabelText(/completed/i));
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const putCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect(String(putCall[0])).toBe('/api/v1/followups/9');
    const body = JSON.parse(String(putCall[1].body));
    expect(body.notes).toBe('new');
    expect(body.completed).toBe(true);
    expect(await screen.findByText('new')).toBeInTheDocument();
  });

  it('opens a confirmation modal and deletes the followup on confirm', async () => {
    let listResponse = pagedFollowups([
      { id: 9, contactId: 1, followupTypeId: 1, notes: 'x', whenAt: '2026-05-01T15:00:00Z' },
    ]);
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        listResponse = pagedFollowups([]);
        return Promise.resolve(noContentResponse());
      }
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(listResponse.clone());
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText('x');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/scheduled for/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const del = fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE')!;
    expect(String(del[0])).toBe('/api/v1/followups/9');
    expect(await screen.findByText(/no followups/i)).toBeInTheDocument();
  });

  it('cancel on the delete modal closes it without calling the API', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) {
        return Promise.resolve(pagedFollowups([
          { id: 9, contactId: 1, followupTypeId: 1, notes: 'x', whenAt: '2026-05-01T15:00:00Z' },
        ]));
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText('x');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('shows "Deleting…" while delete mutation is in flight', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return new Promise(() => {});
      if (url.startsWith('/api/v1/followups?')) {
        return Promise.resolve(pagedFollowups([
          { id: 9, contactId: 1, followupTypeId: 1, notes: 'x', whenAt: '2026-05-01T15:00:00Z' },
        ]));
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText('x');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('renders the modal contact field with no options while the contacts lookup is still loading', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(pagedFollowups([]));
      if (url.startsWith('/api/v1/followup-types')) return new Promise(() => {});
      if (url.startsWith('/api/v1/contacts')) return new Promise(() => {});
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByText(/no followups/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const contactInput = within(dialog).getByPlaceholderText(/search contacts/i);
    fireEvent.focus(contactInput);
    expect(await within(dialog).findByText(/no matches found/i)).toBeInTheDocument();
  });

  it('clears the contact selection back to none when the typeahead is emptied in the modal', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/followups?')) return Promise.resolve(pagedFollowups([]));
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText(/no followups/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const contactInput = within(dialog).getByPlaceholderText(/search contacts/i);
    fireEvent.focus(contactInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: /ada/i }));
    expect((contactInput as HTMLInputElement).value).toBe('Ada');

    fireEvent.change(contactInput, { target: { value: '' } });
    fireEvent.change(within(dialog).getByLabelText(/^type$/i), { target: { value: '1' } });
    fireEvent.change(within(dialog).getByLabelText(/^when$/i), { target: { value: '2026-05-01T10:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/pick a contact/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('shows the API error inside the delete modal when delete fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return Promise.resolve(jsonResponse(409, { message: 'has dependents' }));
      if (url.startsWith('/api/v1/followups?')) {
        return Promise.resolve(pagedFollowups([
          { id: 9, contactId: 1, followupTypeId: 1, notes: 'x', whenAt: '2026-05-01T15:00:00Z' },
        ]));
      }
      if (url.startsWith('/api/v1/followup-types')) return Promise.resolve(followupTypes());
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada' }]));
    });
    renderList();
    await screen.findByText('x');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByText(/has dependents/i)).toBeInTheDocument();
  });
});
