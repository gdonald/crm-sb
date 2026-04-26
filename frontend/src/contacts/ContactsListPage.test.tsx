import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import ContactsListPage from './ContactsListPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

function pagedContacts(content: { id: number; firstName: string; lastName?: string; email?: string; companyId?: number }[], totalPages = 1) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, companyId: c.companyId ?? 1, firstName: c.firstName,
      lastName: c.lastName ?? null, email: c.email ?? null,
      phone: null, title: null, notes: null,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 20, number: 0, totalElements: content.length, totalPages },
  });
}

function pagedCompanies(content: { id: number; name: string }[]) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, name: c.name, domain: null, industry: null, size: null, notes: null,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 200, number: 0, totalElements: content.length, totalPages: 1 },
  });
}

describe('ContactsListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/contacts', href: '' });
    vi.stubGlobal('confirm', vi.fn(() => true));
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
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    expect(await screen.findByText('ada@acme.test')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Acme' })).toBeInTheDocument();
  });

  it('shows the empty-state message when no contacts are returned', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    expect(await screen.findByText(/no contacts/i)).toBeInTheDocument();
  });

  it('refetches when search submitted', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    await screen.findByText(/no contacts/i);
    fireEvent.change(screen.getByPlaceholderText(/search by name or email/i), { target: { value: 'ada' } });
    fireEvent.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('q=ada'))).toBe(true);
    });
  });

  it('clears the company filter when "All companies" is reselected', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 7, name: 'Globex' }]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    await screen.findByText(/no contacts/i);
    const select = screen.getByDisplayValue(/all companies/i);
    fireEvent.change(select, { target: { value: '7' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('companyId=7'))).toBe(true);
    });
    fireEvent.change(select, { target: { value: '' } });
    await waitFor(() => {
      const callsAfterClear = fetchMock.mock.calls.filter(([url]) =>
        String(url).startsWith('/api/v1/contacts') && !String(url).includes('companyId='));
      expect(callsAfterClear.length).toBeGreaterThan(1);
    });
  });

  it('filters by selected company', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(pagedContacts([]));
      return Promise.resolve(pagedCompanies([{ id: 7, name: 'Globex' }]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    await screen.findByText(/no contacts/i);
    fireEvent.change(screen.getByDisplayValue(/all companies/i), { target: { value: '7' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('companyId=7'))).toBe(true);
    });
  });

  it('renders dashes for contacts with no email/phone/title', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Bare', companyId: 1 }]));
      }
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    await screen.findByRole('cell', { name: /bare/i });
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });

  it('paginates with Next and Prev when there are multiple pages', async () => {
    let callCount = 0;
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        callCount++;
        return Promise.resolve(pagedContacts([{ id: callCount, firstName: 'Person' + callCount, email: `p${callCount}@x.test` }], 3));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    await screen.findByText('p1@x.test');
    fireEvent.click(screen.getByText(/^next$/i));
    await screen.findByText('p2@x.test');
    fireEvent.click(screen.getByText(/^previous$/i));
    await screen.findByText('p3@x.test');
  });

  it('falls back to displaying #id when the company is not in the lookup', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'ada@x.test', companyId: 999 }]));
      }
      return Promise.resolve(pagedCompanies([]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    expect(await screen.findByRole('link', { name: '#999' })).toBeInTheDocument();
  });

  it('does NOT delete when the user cancels the confirm dialog', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 9, firstName: 'Ada', email: 'ada@x.test' }]));
      }
      return Promise.resolve(pagedCompanies([{ id: 1, name: 'Acme' }]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    await screen.findByText('ada@x.test');
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('renders rows even while the companies lookup is still loading', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) {
        return Promise.resolve(pagedContacts([{ id: 1, firstName: 'Ada', email: 'ada@x.test', companyId: 99 }]));
      }
      return new Promise(() => {});
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    expect(await screen.findByRole('link', { name: '#99' })).toBeInTheDocument();
  });

  it('shows error alert when the contacts query fails', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(jsonResponse(500, { message: 'list boom' }));
      return Promise.resolve(pagedCompanies([]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    expect(await screen.findByText(/list boom/i)).toBeInTheDocument();
  });

  it('deletes a contact via the row Delete button', async () => {
    let listResponse = pagedContacts([{ id: 9, firstName: 'Ada', email: 'ada@acme.test' }]);
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        listResponse = pagedContacts([]);
        return Promise.resolve(noContentResponse());
      }
      if (url.startsWith('/api/v1/contacts')) return Promise.resolve(listResponse.clone());
      return Promise.resolve(pagedCompanies([]));
    });
    renderWithProviders(
      <Routes><Route path="/contacts" element={<ContactsListPage />} /></Routes>,
      '/contacts',
    );
    await screen.findByText('ada@acme.test');
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
    });
  });
});
