import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import ContactsListPage from '../../src/contacts/ContactsListPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';
import { resetIntersectionObservers, triggerLastIntersection } from '../test-setup';

const fetchMock = vi.fn();

function pagedContacts(
  content: { id: number; firstName: string; lastName?: string; email?: string; companyId?: number }[],
  opts: { number?: number; totalPages?: number; totalElements?: number } = {},
) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, companyId: c.companyId ?? 1, firstName: c.firstName,
      lastName: c.lastName ?? null, email: c.email ?? null,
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

function pagedCompanies(content: { id: number; name: string }[]) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, name: c.name,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 200, number: 0, totalElements: content.length, totalPages: 1 },
  });
}

function renderList() {
  return renderWithProviders(
    <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
    '/contacts',
  );
}

describe('ContactsListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    resetIntersectionObservers();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/contacts', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders contacts joined with company names', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 9, firstName: 'Ada', email: 'ada@acme.test', companyId: 1 }]));
      }
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderList();
    expect(await screen.findByText('ada@acme.test')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Acme' })).toBeInTheDocument();
  });

  it('shows the empty-state message when no contacts are returned', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    expect(await screen.findByText(/no contacts/i)).toBeInTheDocument();
  });

  it('loads the first page with size=20 sorted by firstName asc and shows the scroll sentinel when more pages exist', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts(
          [{ id: 1, firstName: 'Ada', email: 'a@x.test' }],
          { number: 0, totalPages: 3, totalElements: 50 },
        ));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('a@x.test');

    const firstContactsCall = fetchMock.mock.calls.find(([url]) => String(url).startsWith('/api/v1/contacts'))!;
    const url = String(firstContactsCall[0]);
    expect(url).toContain('page=0');
    expect(url).toContain('size=20');
    expect(url).toContain('sort=firstName%2Casc');
    expect(screen.getByTestId('contacts-scroll-sentinel')).toBeInTheDocument();
    expect(screen.getByText(/scroll for more/i)).toBeInTheDocument();
  });

  it('toggles firstName sort between asc, desc and back to asc when the Name header is clicked', async () => {
    let call = 0;
    fetchMock.mockImplementation((url: string) => {
      if (!url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedCompanies([]));
      call++;
      const which = call === 1 ? 'a@x.test' : call === 2 ? 'z@x.test' : 'a@x.test';
      return Promise.resolve(pagedContacts([{ id: call, firstName: 'Ada', email: which }]));
    });
    renderList();
    await screen.findByText('a@x.test');

    expect(screen.getByRole('columnheader', { name: /^name/i })).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(screen.getByRole('button', { name: /^name/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=firstName%2Cdesc');
    });
    await screen.findByText('z@x.test');
    expect(screen.getByRole('columnheader', { name: /^name/i })).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(screen.getByRole('button', { name: /^name/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=firstName%2Casc');
    });
  });

  it('switches sort to email when the Email header is clicked and back to firstName when Name is clicked', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (!url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedCompanies([]));
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'a@x.test' }]));
    });
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^email/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=email%2Casc');
    });
    await waitFor(() => {
      expect(screen.getByRole('columnheader', { name: /^email/i })).toHaveAttribute('aria-sort', 'ascending');
    });

    fireEvent.click(screen.getByRole('button', { name: /^name/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=firstName%2Casc');
    });
  });

  it('sorts by company name when the Company header is clicked', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (!url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedCompanies([]));
      return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'a@x.test' }]));
    });
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^company/i }));
    await waitFor(() => {
      const last = String(fetchMock.mock.calls.at(-1)?.[0] ?? '');
      expect(last).toContain('sort=company.name%2Casc');
    });
    await waitFor(() => {
      expect(screen.getByRole('columnheader', { name: /^company/i })).toHaveAttribute('aria-sort', 'ascending');
    });
  });

  it('does NOT show the scroll sentinel on a single-page result', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'a@x.test' }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('a@x.test');
    expect(screen.queryByTestId('contacts-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('appends the next page when the sentinel scrolls into view', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (!url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedCompanies([]));
      }
      if (String(url).includes('page=1')) {
        return Promise.resolve(pagedContacts(
          [{ id: 2, firstName: 'Bea', email: 'b@x.test' }],
          { number: 1, totalPages: 2, totalElements: 21 },
        ));
      }
      return Promise.resolve(pagedContacts(
        [{ id: 1, firstName: 'Ada', email: 'a@x.test' }],
        { number: 0, totalPages: 2, totalElements: 21 },
      ));
    });
    renderList();
    await screen.findByText('a@x.test');

    triggerLastIntersection(true);

    expect(await screen.findByText('b@x.test')).toBeInTheDocument();
    expect(screen.getByText('a@x.test')).toBeInTheDocument();
    expect(screen.queryByTestId('contacts-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('does not double-fire fetchNextPage while a fetch is in flight', async () => {
    let contactsCalls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (!url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedCompanies([]));
      }
      contactsCalls++;
      if (contactsCalls === 1) {
        return Promise.resolve(pagedContacts(
          [{ id: 1, firstName: 'Ada', email: 'a@x.test' }],
          { number: 0, totalPages: 3, totalElements: 50 },
        ));
      }
      return new Promise(() => {});
    });
    renderList();
    await screen.findByText('a@x.test');

    triggerLastIntersection(true);
    triggerLastIntersection(true);
    triggerLastIntersection(true);

    await waitFor(() => expect(contactsCalls).toBe(2));
    expect(contactsCalls).toBe(2);
  });

  it('ignores intersection events when the sentinel is not visible', async () => {
    let contactsCalls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (!url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedCompanies([]));
      }
      contactsCalls++;
      return Promise.resolve(pagedContacts(
        [{ id: 1, firstName: 'Ada', email: 'a@x.test' }],
        { number: 0, totalPages: 3, totalElements: 50 },
      ));
    });
    renderList();
    await screen.findByText('a@x.test');

    triggerLastIntersection(false);

    await new Promise((r) => setTimeout(r, 50));
    expect(contactsCalls).toBe(1);
  });

  it('refetches with the debounced search query once at least 2 characters are typed', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'a@x.test' }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('a@x.test');

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'ad' } });

    await waitFor(() => {
      const called = fetchMock.mock.calls.some(([url]) =>
        String(url).startsWith('/api/v1/contacts') && String(url).includes('q=ad'));
      expect(called).toBe(true);
    });
  });

  it('does not fire a search when the input has fewer than 2 characters', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'a@x.test' }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('a@x.test');
    const initialContactsCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith('/api/v1/contacts')).length;

    fireEvent.change(screen.getByLabelText(/^search$/i), { target: { value: 'a' } });

    await new Promise((r) => setTimeout(r, 350));
    const afterContactsCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith('/api/v1/contacts')).length;
    expect(afterContactsCalls).toBe(initialContactsCalls);
    expect(fetchMock.mock.calls.some(([url]) =>
      String(url).startsWith('/api/v1/contacts') && String(url).includes('q='))).toBe(false);
  });

  it('keeps the active filter when backspacing from 2 chars down to 1', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'a@x.test' }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('a@x.test');

    const input = screen.getByLabelText(/^search$/i);
    fireEvent.change(input, { target: { value: 'ad' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) =>
        String(url).startsWith('/api/v1/contacts') && String(url).includes('q=ad'))).toBe(true);
    });
    const callsAfterSearch = fetchMock.mock.calls.length;

    fireEvent.change(input, { target: { value: 'a' } });
    await new Promise((r) => setTimeout(r, 350));
    expect(fetchMock.mock.calls.length).toBe(callsAfterSearch);
  });

  it('clears the filter when the input is fully emptied', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'a@x.test' }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('a@x.test');

    const input = screen.getByLabelText(/^search$/i);
    fireEvent.change(input, { target: { value: 'ad' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) =>
        String(url).startsWith('/api/v1/contacts') && String(url).includes('q=ad'))).toBe(true);
    });

    fireEvent.change(input, { target: { value: '' } });
    await waitFor(() => {
      const last = [...fetchMock.mock.calls]
        .reverse()
        .find(([url]) => String(url).startsWith('/api/v1/contacts'))?.[0] as string | undefined;
      expect(last && !last.includes('q=')).toBe(true);
    });
  });

  it('filters by selected company via the typeahead picker', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 7, name: 'Globex' }]));
    });
    renderList();
    await screen.findByText(/no contacts/i);

    const filterInput = screen.getByPlaceholderText(/all companies/i);
    fireEvent.focus(filterInput);
    fireEvent.click(await screen.findByRole('option', { name: 'Globex' }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('companyId=7'))).toBe(true);
    });
  });

  it('clears the company filter when the typeahead selection is removed', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 7, name: 'Globex' }]));
    });
    renderList();
    await screen.findByText(/no contacts/i);

    const filterInput = screen.getByPlaceholderText(/all companies/i);
    fireEvent.focus(filterInput);
    fireEvent.click(await screen.findByRole('option', { name: 'Globex' }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('companyId=7'))).toBe(true);
    });

    fireEvent.change(filterInput, { target: { value: '' } });
    await waitFor(() => {
      const callsAfterClear = fetchMock.mock.calls.filter(([url]) =>
        String(url).startsWith('/api/v1/contacts') && !String(url).includes('companyId='));
      expect(callsAfterClear.length).toBeGreaterThan(1);
    });
  });

  it('renders a dash for contacts with no email', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Bare', companyId: 1 }]));
      }
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderList();
    await screen.findByRole('cell', { name: /bare/i });
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);
  });

  it('falls back to displaying #id when the company is not in the lookup', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'ada@x.test', companyId: 999 }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    expect(await screen.findByRole('link', { name: '#999' })).toBeInTheDocument();
  });

  it('renders rows even while the companies lookup is still loading', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'ada@x.test', companyId: 99 }]));
      }
      return new Promise(() => {});
    });
    renderList();
    expect(await screen.findByRole('link', { name: '#99' })).toBeInTheDocument();
  });

  it('shows error alert when the contacts query fails', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(jsonResponse(500, { message: 'list boom' }));
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    expect(await screen.findByText(/list boom/i)).toBeInTheDocument();
  });

  it('opens a modal to create a new contact and saves it', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url).includes('/contacts')) {
        return Promise.resolve(jsonResponse(201, {
          id: 9, companyId: 1, firstName: 'Ada', lastName: '', email: 'ada@x.test',
          createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
        }));
      }
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderList();
    await screen.findByText(/no contacts/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/new contact/i)).toBeInTheDocument();

    const companyInput = within(dialog).getByPlaceholderText(/search companies/i);
    fireEvent.focus(companyInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'Ada' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'ada@x.test' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
    expect(String(postCall[0])).toBe('/api/v1/companies/1/contacts');
    expect(JSON.parse(String(postCall[1].body))).toEqual({
      firstName: 'Ada', lastName: '', email: 'ada@x.test',
    });
  });

  it('renders the modal company field with no options while the companies lookup is still loading', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return new Promise(() => {});
    });
    renderList();
    await screen.findByText(/no contacts/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const companyInput = within(dialog).getByPlaceholderText(/search companies/i);
    fireEvent.focus(companyInput);
    expect(await within(dialog).findByText(/no matches found/i)).toBeInTheDocument();
  });

  it('clears the company selection back to none when the typeahead is emptied in the modal', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderList();
    await screen.findByText(/no contacts/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const companyInput = within(dialog).getByPlaceholderText(/search companies/i);
    fireEvent.focus(companyInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    expect((companyInput as HTMLInputElement).value).toBe('Acme');

    fireEvent.change(companyInput, { target: { value: '' } });
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'Ada' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/pick a company/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('shows a validation error when no company is selected', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderList();
    await screen.findByText(/no contacts/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'Ada' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/pick a company/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('opens an edit modal pre-filled with row values and updates via PUT', async () => {
    let listResponse = pagedContacts([{ id: 9, firstName: 'Ada', lastName: 'Lovelace', email: 'old@x.test', companyId: 1 }]);
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        listResponse = pagedContacts([{ id: 9, firstName: 'Ada', lastName: 'Lovelace', email: 'new@x.test', companyId: 1 }]);
        return Promise.resolve(jsonResponse(200, {
          id: 9, companyId: 1, firstName: 'Ada', lastName: 'Lovelace', email: 'new@x.test',
          createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
        }));
      }
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(listResponse.clone());
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderList();
    await screen.findByText('old@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByLabelText(/^first name$/i) as HTMLInputElement).value).toBe('Ada');
    expect((within(dialog).getByLabelText(/^email$/i) as HTMLInputElement).value).toBe('old@x.test');

    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'new@x.test' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const putCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect(String(putCall[0])).toBe('/api/v1/contacts/9');
    expect(JSON.parse(String(putCall[1].body))).toEqual({
      companyId: 1, firstName: 'Ada', lastName: 'Lovelace', email: 'new@x.test',
    });
    expect(await screen.findByText('new@x.test')).toBeInTheDocument();
  });

  it('shows the API error inside the form modal when create fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return Promise.resolve(jsonResponse(409, { message: 'duplicate email' }));
      }
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderList();
    await screen.findByText(/no contacts/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const companyInput = within(dialog).getByPlaceholderText(/search companies/i);
    fireEvent.focus(companyInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'Ada' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/duplicate email/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows "Saving…" on the form modal while the mutation is in flight', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return new Promise(() => {});
      }
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderList();
    await screen.findByText(/no contacts/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const companyInput = within(dialog).getByPlaceholderText(/search companies/i);
    fireEvent.focus(companyInput);
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    fireEvent.change(within(dialog).getByLabelText(/^first name$/i), { target: { value: 'Ada' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('cancel button closes the form modal without calling the API', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderList();
    await screen.findByText(/no contacts/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('opens a confirmation modal and deletes the contact on confirm', async () => {
    let listResponse = pagedContacts([{ id: 9, firstName: 'Ada', email: 'ada@x.test' }]);
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        listResponse = pagedContacts([]);
        return Promise.resolve(noContentResponse());
      }
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(listResponse.clone());
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('ada@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/delete contact/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Ada/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const del = fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE')!;
    expect(String(del[0])).toBe('/api/v1/contacts/9');
    expect(await screen.findByText(/no contacts/i)).toBeInTheDocument();
  });

  it('cancel on the delete modal closes it without calling the API', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 9, firstName: 'Ada', email: 'ada@x.test' }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('ada@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('shows "Deleting…" on the delete button while the mutation is in flight', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return new Promise(() => {});
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 9, firstName: 'Ada', email: 'ada@x.test' }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('ada@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('shows the API error inside the delete modal when delete fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return Promise.resolve(jsonResponse(409, { message: 'has dependents' }));
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 9, firstName: 'Ada', email: 'ada@x.test' }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderList();
    await screen.findByText('ada@x.test');

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByText(/has dependents/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
