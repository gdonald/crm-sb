import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import LeadsListPage from '../../src/leads/LeadsListPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';
import { resetIntersectionObservers, triggerLastIntersection } from '../test-setup';

const fetchMock = vi.fn();

interface RowInput {
  id: number;
  firstName?: string | null;
  lastName?: string;
  companyName?: string | null;
  email?: string | null;
  phone?: string | null;
  leadStatusId?: number;
  leadStatusName?: string | null;
  converted?: boolean;
}

function pagedLeads(content: RowInput[], opts: { number?: number; totalPages?: number; totalElements?: number } = {}) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id,
      leadStatusId: c.leadStatusId ?? 1,
      leadStatusName: c.leadStatusName === undefined ? 'new' : c.leadStatusName,
      firstName: c.firstName === undefined ? 'Ada' : c.firstName,
      lastName: c.lastName ?? 'Lovelace',
      companyName: c.companyName === undefined ? 'Acme' : c.companyName,
      phone: c.phone === undefined ? '555-1212' : c.phone,
      email: c.email === undefined ? 'ada@example.test' : c.email,
      converted: c.converted ?? c.leadStatusName === 'converted',
      createdAt: '2026-05-01T00:00:00Z',
      updatedAt: '2026-05-01T00:00:00Z',
    })),
    page: {
      size: 20,
      number: opts.number ?? 0,
      totalElements: opts.totalElements ?? content.length,
      totalPages: opts.totalPages ?? 1,
    },
  });
}

const DEFAULT_STATUSES = [
  { id: 1, name: 'new' }, { id: 2, name: 'contacted' }, { id: 3, name: 'qualified' },
  { id: 4, name: 'unqualified' }, { id: 5, name: 'converted' }, { id: 6, name: 'lost' },
];

function leadStatuses(content = DEFAULT_STATUSES) {
  return jsonResponse(200, content);
}

function renderList() {
  return renderWithProviders(
    <Routes><Route path="/leads" element={<LeadsListPage />} /></Routes>,
    '/leads',
  );
}

describe('LeadsListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    resetIntersectionObservers();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/leads', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders lead rows with name, company, email, phone, and status badge', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([
          { id: 1, firstName: 'Ada', lastName: 'Lovelace', companyName: 'Acme', email: 'ada@x.test', phone: '555' },
        ]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    expect(await screen.findByRole('cell', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Acme' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'ada@x.test' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '555' })).toBeInTheDocument();
    const badges = screen.getAllByText('new');
    expect(badges.some((el) => el.classList.contains('badge'))).toBe(true);
  });

  it('renders the appropriate badge variant for every lead status', async () => {
    const variants: Array<[string, string]> = [
      ['new', 'bg-primary'],
      ['contacted', 'bg-info'],
      ['qualified', 'bg-success'],
      ['unqualified', 'bg-warning'],
      ['converted', 'bg-dark'],
      ['lost', 'bg-secondary'],
      ['custom', 'bg-secondary'],
    ];
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads(
          variants.map(([name], i) => ({
            id: i + 1,
            firstName: `User${i}`,
            lastName: 'X',
            leadStatusId: i + 1,
            leadStatusName: name,
          })),
        ));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'User0 X' });
    for (const [name, expectedClass] of variants) {
      const badge = screen.getAllByText(name).find((el) => el.classList.contains('badge'));
      expect(badge).toBeDefined();
      expect(badge!.classList.contains(expectedClass)).toBe(true);
    }
  });

  it('shows the empty-state message when no leads are returned', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(pagedLeads([]));
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    expect(await screen.findByText(/no leads/i)).toBeInTheDocument();
  });

  it('renders em-dashes for null companyName / email / phone', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([
          { id: 1, firstName: 'Ada', lastName: 'Lovelace', companyName: null, email: null, phone: null },
        ]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });
    expect(screen.getAllByRole('cell', { name: '—' })).toHaveLength(3);
  });

  it('filters by lead status', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(pagedLeads([]));
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByText(/no leads/i);

    fireEvent.change(screen.getByLabelText(/status filter/i), { target: { value: '3' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('leadStatusId=3'))).toBe(true);
    });

    fireEvent.change(screen.getByLabelText(/status filter/i), { target: { value: '' } });
    await waitFor(() => {
      const last = [...fetchMock.mock.calls]
        .reverse()
        .find(([url]) => String(url).startsWith('/api/v1/leads?'))?.[0] as string | undefined;
      expect(last && !last.includes('leadStatusId=')).toBe(true);
    });
  });

  it('paginates via the scroll sentinel', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        if (String(url).includes('page=1')) {
          return Promise.resolve(pagedLeads(
            [{ id: 2, firstName: 'Bea', lastName: 'Arthur' }],
            { number: 1, totalPages: 2, totalElements: 21 },
          ));
        }
        return Promise.resolve(pagedLeads(
          [{ id: 1, firstName: 'Ada', lastName: 'Lovelace' }],
          { number: 0, totalPages: 2, totalElements: 21 },
        ));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });
    expect(screen.getByTestId('leads-scroll-sentinel')).toBeInTheDocument();

    triggerLastIntersection(true);

    expect(await screen.findByRole('cell', { name: 'Bea Arthur' })).toBeInTheDocument();
    expect(screen.queryByTestId('leads-scroll-sentinel')).not.toBeInTheDocument();
  });

  it('does not double-fire fetchNextPage while a fetch is in flight', async () => {
    let calls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        calls++;
        if (calls === 1) {
          return Promise.resolve(pagedLeads(
            [{ id: 1, firstName: 'A', lastName: 'B' }],
            { number: 0, totalPages: 3, totalElements: 50 },
          ));
        }
        return new Promise(() => {});
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'A B' });
    triggerLastIntersection(true);
    triggerLastIntersection(true);
    triggerLastIntersection(true);
    await waitFor(() => expect(calls).toBe(2));
    expect(calls).toBe(2);
  });

  it('ignores intersection events when the sentinel is not visible', async () => {
    let calls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        calls++;
        return Promise.resolve(pagedLeads(
          [{ id: 1, firstName: 'A', lastName: 'B' }],
          { number: 0, totalPages: 3, totalElements: 50 },
        ));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'A B' });
    triggerLastIntersection(false);
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(1);
  });

  it('shows error alert when the leads query fails', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(jsonResponse(500, { message: 'list boom' }));
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    expect(await screen.findByText(/list boom/i)).toBeInTheDocument();
  });

  it('opens a modal to create a new lead and posts default status of "new"', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url) === '/api/v1/leads') {
        return Promise.resolve(jsonResponse(201, {
          id: 9, leadStatusId: 1, leadStatusName: 'new',
          firstName: 'Ada', lastName: 'Lovelace', companyName: null,
          email: 'ada@x.test', phone: null,
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
        }));
      }
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(pagedLeads([]));
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByText(/no leads/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText(/last name/i), { target: { value: 'Lovelace' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'ada@x.test' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
    const body = JSON.parse(String(post[1].body));
    expect(body.lastName).toBe('Lovelace');
    expect(body.email).toBe('ada@x.test');
    expect(body.leadStatusId).toBe(1);
  });

  it('opens the edit modal with empty status list when the statuses query is still loading', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([{ id: 9, firstName: 'Ada', lastName: 'Lovelace' }]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return new Promise(() => {});
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    const statusSelect = within(dialog).getByLabelText(/^status$/i) as HTMLSelectElement;
    expect(within(statusSelect).queryAllByRole('option')).toHaveLength(1);
  });

  it('opens the create modal with empty status list when the statuses query is still loading', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(pagedLeads([]));
      if (url.startsWith('/api/v1/lead-statuses')) return new Promise(() => {});
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByText(/no leads/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    const statusSelect = within(dialog).getByLabelText(/^status$/i) as HTMLSelectElement;
    expect(within(statusSelect).queryAllByRole('option')).toHaveLength(1);
  });

  it('createLead omits email when only phone is provided', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url) === '/api/v1/leads') {
        return Promise.resolve(jsonResponse(201, {
          id: 9, leadStatusId: 1, leadStatusName: 'new',
          firstName: null, lastName: 'Lovelace', companyName: null,
          email: null, phone: '555-1212',
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
        }));
      }
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(pagedLeads([]));
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByText(/no leads/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/last name/i), { target: { value: 'Lovelace' } });
    fireEvent.change(within(dialog).getByLabelText(/^phone$/i), { target: { value: '555-1212' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
    const body = JSON.parse(String(post[1].body));
    expect(body.email).toBeUndefined();
    expect(body.phone).toBe('555-1212');
    expect(body.firstName).toBeUndefined();
    expect(body.companyName).toBeUndefined();
  });

  it('shows validation errors when last name and contact info are missing', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(pagedLeads([]));
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByText(/no leads/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/last name is required/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/email or phone is required/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('shows API error inside the modal when create fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return Promise.resolve(jsonResponse(409, { message: 'boom save' }));
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(pagedLeads([]));
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByText(/no leads/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/last name/i), { target: { value: 'Lovelace' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'ada@x.test' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByText(/boom save/i)).toBeInTheDocument();
  });

  it('shows "Saving…" while the create mutation is in flight', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return new Promise(() => {});
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(pagedLeads([]));
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByText(/no leads/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/last name/i), { target: { value: 'Lovelace' } });
    fireEvent.change(within(dialog).getByLabelText(/^email$/i), { target: { value: 'ada@x.test' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    expect(await within(dialog).findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('cancel button closes the form modal without calling the API', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(pagedLeads([]));
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByText(/no leads/i);

    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('opens an edit modal pre-filled with the row values and updates via PUT', async () => {
    let listResponse = pagedLeads([
      { id: 9, firstName: 'Ada', lastName: 'Lovelace', companyName: 'Acme',
        email: 'ada@x.test', phone: '555', leadStatusId: 1, leadStatusName: 'new' },
    ]);
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        listResponse = pagedLeads([
          { id: 9, firstName: 'Ada', lastName: 'Byron', companyName: 'Acme',
            email: 'ada@x.test', phone: '555', leadStatusId: 2, leadStatusName: 'contacted' },
        ]);
        return Promise.resolve(jsonResponse(200, {
          id: 9, leadStatusId: 2, leadStatusName: 'contacted',
          firstName: 'Ada', lastName: 'Byron', companyName: 'Acme',
          email: 'ada@x.test', phone: '555',
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-02T00:00:00Z',
        }));
      }
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(listResponse.clone());
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByLabelText(/last name/i) as HTMLInputElement).value).toBe('Lovelace');

    fireEvent.change(within(dialog).getByLabelText(/last name/i), { target: { value: 'Byron' } });
    fireEvent.change(within(dialog).getByLabelText(/^status$/i), { target: { value: '2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    expect(String(put[0])).toBe('/api/v1/leads/9');
    const body = JSON.parse(String(put[1].body));
    expect(body.lastName).toBe('Byron');
    expect(body.leadStatusId).toBe(2);
    expect(await screen.findByRole('cell', { name: 'Ada Byron' })).toBeInTheDocument();
  });

  it('opens a confirmation modal and deletes the lead on confirm', async () => {
    let listResponse = pagedLeads([{ id: 9, firstName: 'Ada', lastName: 'Lovelace' }]);
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        listResponse = pagedLeads([]);
        return Promise.resolve(noContentResponse());
      }
      if (url.startsWith('/api/v1/leads?')) return Promise.resolve(listResponse.clone());
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const del = fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE')!;
    expect(String(del[0])).toBe('/api/v1/leads/9');
    expect(await screen.findByText(/no leads/i)).toBeInTheDocument();
  });

  it('cancel on the delete modal closes it without calling the API', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([{ id: 9, firstName: 'Ada', lastName: 'Lovelace' }]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('shows API error inside the delete modal when delete fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return Promise.resolve(jsonResponse(409, { message: 'cannot delete' }));
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([{ id: 9, firstName: 'Ada', lastName: 'Lovelace' }]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByText(/cannot delete/i)).toBeInTheDocument();
  });

  it('shows "Deleting…" while delete mutation is in flight', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return new Promise(() => {});
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([{ id: 9, firstName: 'Ada', lastName: 'Lovelace' }]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

    expect(await within(dialog).findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('opens convert modal and posts to convert endpoint, navigating to the new company', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url).includes('/convert')) {
        return Promise.resolve(jsonResponse(200, { leadId: 9, companyId: 100, contactId: 200 }));
      }
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([{ id: 9, firstName: 'Ada', lastName: 'Lovelace', companyName: 'Acme' }]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^convert$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^convert$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const post = fetchMock.mock.calls.find(([url, init]) =>
      String(url).includes('/convert') && init?.method === 'POST')!;
    expect(String(post[0])).toBe('/api/v1/leads/9/convert');
  });

  it('blocks convert when company name is missing', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([
          { id: 9, firstName: 'Ada', lastName: 'Lovelace', companyName: null },
        ]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^convert$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/company name is required/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^convert$/i })).toBeDisabled();
  });

  it('blocks convert when only first name is missing', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([
          { id: 9, firstName: null, lastName: 'Lovelace', companyName: 'Acme' },
        ]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^convert$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/first name is required/i)).toBeInTheDocument();
    expect(within(dialog).queryByText(/company name is required/i)).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^convert$/i })).toBeDisabled();
  });

  it('blocks convert when both company and first name are missing and shows separator', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([
          { id: 9, firstName: null, lastName: 'Lovelace', companyName: null },
        ]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^convert$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/company name is required/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/first name is required/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^convert$/i })).toBeDisabled();
  });

  it('disables Delete button on converted leads with explanatory tooltip', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([
          { id: 9, firstName: 'Ada', lastName: 'Lovelace', leadStatusId: 5, leadStatusName: 'converted', converted: true },
        ]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });
    const deleteBtn = screen.getByRole('button', { name: /^delete$/i });
    expect(deleteBtn).toBeDisabled();
    expect(deleteBtn).toHaveAttribute('title', expect.stringMatching(/converted/i));
  });

  it('disables Convert button on already-converted leads in the row', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([
          { id: 9, firstName: 'Ada', lastName: 'Lovelace', leadStatusId: 5, leadStatusName: 'converted' },
        ]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });
    expect(screen.getByRole('button', { name: /^convert$/i })).toBeDisabled();
  });

  it('shows API error inside convert modal when conversion fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url).includes('/convert')) {
        return Promise.resolve(jsonResponse(409, { message: 'already converted' }));
      }
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([{ id: 9, firstName: 'Ada', lastName: 'Lovelace', companyName: 'Acme' }]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^convert$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^convert$/i }));

    expect(await within(dialog).findByText(/already converted/i)).toBeInTheDocument();
  });

  it('shows "Converting…" while convert mutation is in flight', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url).includes('/convert')) return new Promise(() => {});
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([{ id: 9, firstName: 'Ada', lastName: 'Lovelace', companyName: 'Acme' }]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^convert$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^convert$/i }));

    expect(await within(dialog).findByRole('button', { name: /converting/i })).toBeDisabled();
  });

  it('cancel on convert modal closes without calling the API', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/leads?')) {
        return Promise.resolve(pagedLeads([{ id: 9, firstName: 'Ada', lastName: 'Lovelace', companyName: 'Acme' }]));
      }
      if (url.startsWith('/api/v1/lead-statuses')) return Promise.resolve(leadStatuses());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderList();
    await screen.findByRole('cell', { name: 'Ada Lovelace' });

    fireEvent.click(screen.getByRole('button', { name: /^convert$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([url, init]) =>
      String(url).includes('/convert') && init?.method === 'POST')).toBe(false);
  });
});
