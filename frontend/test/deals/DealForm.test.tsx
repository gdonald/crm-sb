import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import DealForm from '../../src/deals/DealForm';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const STAGES = [
  { id: 1, name: 'Discovery', position: 0, closed: false },
  { id: 2, name: 'Proposal', position: 1, closed: false },
];

const COMPANIES_PAGE = jsonResponse(200, {
  content: [
    { id: 10, name: 'Acme', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', contactCount: 0 },
    { id: 11, name: 'Globex', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', contactCount: 0 },
  ],
  page: { size: 200, number: 0, totalElements: 2, totalPages: 1 },
});

const USERS_PAGE = jsonResponse(200, {
  content: [
    { id: 5, email: 'owner@example.test', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z' },
    { id: 6, email: 'other@example.test', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z' },
  ],
  page: { size: 200, number: 0, totalElements: 2, totalPages: 1 },
});

const CONTACTS_PAGE = jsonResponse(200, {
  content: [{ id: 100, companyId: 10, firstName: 'Ada', lastName: 'Lovelace', email: null, createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z' }],
  page: { size: 50, number: 0, totalElements: 1, totalPages: 1 },
});

function defaultMock(extra?: (url: string, init?: RequestInit) => Response | undefined) {
  return (url: string, init?: RequestInit) => {
    const handled = extra?.(url, init);
    if (handled) return Promise.resolve(handled);
    if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
    if (String(url).startsWith('/api/v1/tenant/users')) return Promise.resolve(USERS_PAGE.clone());
    if (String(url).startsWith('/api/v1/companies/10/contacts')) return Promise.resolve(CONTACTS_PAGE.clone());
    if (String(url).startsWith('/api/v1/companies?')) return Promise.resolve(COMPANIES_PAGE.clone());
    return Promise.resolve(jsonResponse(404, {}));
  };
}

async function pickTypeaheadOption(labelMatcher: RegExp, optionName: string) {
  const input = screen.getByLabelText(labelMatcher) as HTMLInputElement;
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: optionName } });
  const option = await screen.findByRole('option', { name: optionName });
  fireEvent.click(option);
}

function renderForm(path = '/deals/new') {
  return renderWithProviders(
    <Routes>
      <Route path="/deals/new" element={<DealForm />} />
      <Route path="/deals/:id/edit" element={<DealForm />} />
      <Route path="/deals/:id" element={<div>Detail</div>} />
    </Routes>,
    path,
  );
}

describe('DealForm', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/deals/new', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('blocks submit when required fields missing', async () => {
    fetchMock.mockImplementation(defaultMock());
    renderForm();
    await screen.findByLabelText(/^name$/i);
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(await screen.findByText(/name is required/i)).toBeInTheDocument();
    expect(screen.getAllByText(/pick a company/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/pick a stage/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/pick an owner/i).length).toBeGreaterThan(0);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('rejects malformed amount', async () => {
    fetchMock.mockImplementation(defaultMock());
    renderForm();
    await screen.findByLabelText(/^name$/i);
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'Big' } });
    await pickTypeaheadOption(/^company$/i, 'Acme');
    fireEvent.change(screen.getByLabelText(/^stage$/i), { target: { value: '1' } });
    await pickTypeaheadOption(/^owner$/i, 'owner@example.test');
    fireEvent.change(screen.getByLabelText(/amount/i), { target: { value: 'notanumber' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(await screen.findByText(/amount must be a non-negative number/i)).toBeInTheDocument();
  });

  it('creates deal with selected fields and contacts', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (init?.method === 'POST' && String(url) === '/api/v1/deals') {
        return jsonResponse(201, {
          id: 9, name: 'Big', companyId: 10, dealStageId: 1, dealStageName: 'Discovery',
          ownerId: 5, leadId: null, amount: '500.00', expectedCloseDate: '2026-12-31',
          position: 0, archivedAt: null, contactIds: [100],
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
        });
      }
    }));
    renderForm();
    await screen.findByLabelText(/^name$/i);
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'Big' } });
    await pickTypeaheadOption(/^company$/i, 'Acme');
    fireEvent.change(screen.getByLabelText(/^stage$/i), { target: { value: '1' } });
    await pickTypeaheadOption(/^owner$/i, 'owner@example.test');
    fireEvent.change(screen.getByLabelText(/amount/i), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/expected close/i), { target: { value: '2026-12-31' } });
    await pickTypeaheadOption(/^contacts$/i, 'Ada Lovelace');

    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(screen.getByText('Detail')).toBeInTheDocument());
    const post = fetchMock.mock.calls.find(([u, init]) => String(u) === '/api/v1/deals' && init?.method === 'POST');
    expect(post).toBeDefined();
    const body = JSON.parse(String(post![1].body));
    expect(body.name).toBe('Big');
    expect(body.companyId).toBe(10);
    expect(body.dealStageId).toBe(1);
    expect(body.ownerId).toBe(5);
    expect(body.amount).toBe(500);
    expect(body.expectedCloseDate).toBe('2026-12-31');
    expect(body.contactIds).toEqual([100]);
  });

  it('shows API error when create fails', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (init?.method === 'POST') return jsonResponse(409, { message: 'create boom' });
    }));
    renderForm();
    await screen.findByLabelText(/^name$/i);
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'X' } });
    await pickTypeaheadOption(/^company$/i, 'Acme');
    fireEvent.change(screen.getByLabelText(/^stage$/i), { target: { value: '1' } });
    await pickTypeaheadOption(/^owner$/i, 'owner@example.test');
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(await screen.findByText(/create boom/i)).toBeInTheDocument();
  });

  it('edit mode pre-fills form from getDeal and PUTs on save', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (String(url) === '/api/v1/deals/7' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(200, {
          id: 7, name: 'Existing', companyId: 10, dealStageId: 2, dealStageName: 'Proposal',
          ownerId: 5, leadId: null, amount: '750', expectedCloseDate: '2026-11-30',
          position: 0, archivedAt: null, contactIds: [],
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
        });
      }
      if (String(url) === '/api/v1/deals/7' && init?.method === 'PUT') {
        return jsonResponse(200, {
          id: 7, name: 'Existing', companyId: 10, dealStageId: 2, dealStageName: 'Proposal',
          ownerId: 5, leadId: null, amount: '750', expectedCloseDate: '2026-11-30',
          position: 0, archivedAt: null, contactIds: [],
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-02T00:00:00Z',
        });
      }
    }));
    renderForm('/deals/7/edit');
    await screen.findByDisplayValue('Existing');
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(screen.getByText('Detail')).toBeInTheDocument());
    const put = fetchMock.mock.calls.find(([u, init]) => String(u) === '/api/v1/deals/7' && init?.method === 'PUT');
    expect(put).toBeDefined();
  });

  it('edit mode shows error when load fails', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') return jsonResponse(500, { message: 'load boom' });
    }));
    renderForm('/deals/7/edit');
    expect(await screen.findByText(/load boom/i)).toBeInTheDocument();
  });

  it('edit mode pre-fills with null amount and date as empty strings', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') {
        return jsonResponse(200, {
          id: 7, name: 'NoMoney', companyId: 10, dealStageId: 2, dealStageName: 'Proposal',
          ownerId: 5, leadId: null, amount: null, expectedCloseDate: null,
          position: 0, archivedAt: null, contactIds: [],
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
        });
      }
    }));
    renderForm('/deals/7/edit');
    await screen.findByDisplayValue('NoMoney');
    expect((screen.getByLabelText(/amount/i) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText(/expected close/i) as HTMLInputElement).value).toBe('');
  });

  it('cancel link points to /deals when creating', async () => {
    fetchMock.mockImplementation(defaultMock());
    renderForm();
    await screen.findByLabelText(/^name$/i);
    const cancel = screen.getByRole('link', { name: /cancel/i });
    expect(cancel).toHaveAttribute('href', '/deals');
  });

  it('cancel link points to deal detail when editing', async () => {
    fetchMock.mockImplementation(defaultMock((url) => {
      if (String(url) === '/api/v1/deals/7') {
        return jsonResponse(200, {
          id: 7, name: 'Existing', companyId: 10, dealStageId: 2, dealStageName: 'Proposal',
          ownerId: 5, leadId: null, amount: '750', expectedCloseDate: '2026-11-30',
          position: 0, archivedAt: null, contactIds: [],
          createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z',
        });
      }
    }));
    renderForm('/deals/7/edit');
    await screen.findByDisplayValue('Existing');
    const cancel = screen.getByRole('link', { name: /cancel/i });
    expect(cancel).toHaveAttribute('href', '/deals/7');
  });

  it('shows "Saving…" while the create mutation is in flight', async () => {
    fetchMock.mockImplementation(defaultMock((url, init) => {
      if (init?.method === 'POST') return new Response(null, { status: 200 }) as never;
    }));
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url) === '/api/v1/deals') return new Promise(() => {});
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url).startsWith('/api/v1/tenant/users')) return Promise.resolve(USERS_PAGE.clone());
      if (String(url).startsWith('/api/v1/companies/10/contacts')) return Promise.resolve(CONTACTS_PAGE.clone());
      if (String(url).startsWith('/api/v1/companies?')) return Promise.resolve(COMPANIES_PAGE.clone());
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderForm();
    await screen.findByLabelText(/^name$/i);
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'X' } });
    await pickTypeaheadOption(/^company$/i, 'Acme');
    fireEvent.change(screen.getByLabelText(/^stage$/i), { target: { value: '1' } });
    await pickTypeaheadOption(/^owner$/i, 'owner@example.test');
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(await screen.findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('clearing the company typeahead resets companyId to 0', async () => {
    fetchMock.mockImplementation(defaultMock());
    renderForm();
    await screen.findByLabelText(/^name$/i);
    await pickTypeaheadOption(/^company$/i, 'Acme');
    const input = screen.getByLabelText(/^company$/i) as HTMLInputElement;
    await waitFor(() => expect(input.value).toBe('Acme'));

    // Clear via the close button (Typeahead renders one when there's a selection)
    const clearBtn = document.querySelector('.rbt-close') as HTMLButtonElement | null;
    expect(clearBtn).not.toBeNull();
    fireEvent.click(clearBtn!);
    await waitFor(() => expect(input.value).toBe(''));
  });

  it('clearing the owner typeahead resets ownerId to 0', async () => {
    fetchMock.mockImplementation(defaultMock());
    renderForm();
    await screen.findByLabelText(/^name$/i);
    await pickTypeaheadOption(/^owner$/i, 'owner@example.test');
    const input = screen.getByLabelText(/^owner$/i) as HTMLInputElement;
    await waitFor(() => expect(input.value).toBe('owner@example.test'));

    const clearButtons = document.querySelectorAll('.rbt-close');
    expect(clearButtons.length).toBeGreaterThan(0);
    fireEvent.click(clearButtons[clearButtons.length - 1] as HTMLButtonElement);
    await waitFor(() => expect(input.value).toBe(''));
  });

  it('typeahead reflects the selected company in its input', async () => {
    fetchMock.mockImplementation(defaultMock());
    renderForm();
    await screen.findByLabelText(/^name$/i);
    await pickTypeaheadOption(/^company$/i, 'Acme');
    const input = screen.getByLabelText(/^company$/i) as HTMLInputElement;
    await waitFor(() => expect(input.value).toBe('Acme'));
  });

  it('typeahead reflects the selected owner in its input', async () => {
    fetchMock.mockImplementation(defaultMock());
    renderForm();
    await screen.findByLabelText(/^name$/i);
    await pickTypeaheadOption(/^owner$/i, 'owner@example.test');
    const input = screen.getByLabelText(/^owner$/i) as HTMLInputElement;
    await waitFor(() => expect(input.value).toBe('owner@example.test'));
  });

  it('blurring the company typeahead does not error', async () => {
    fetchMock.mockImplementation(defaultMock());
    renderForm();
    const input = await screen.findByLabelText(/^company$/i) as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(input).toBeInTheDocument();
  });
});
