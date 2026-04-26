import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import ContactForm from './ContactForm';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

function pagedCompanies(content: { id: number; name: string }[]) {
  return jsonResponse(200, {
    content: content.map((c) => ({
      id: c.id, name: c.name, domain: null, industry: null, size: null, notes: null,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 200, number: 0, totalElements: content.length, totalPages: 1 },
  });
}

describe('ContactForm', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/companies/7/contacts/new', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('creates a new contact under a company and navigates to the company detail page', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 7, name: 'Acme' }]))
      .mockResolvedValueOnce(jsonResponse(201, {
        id: 1, companyId: 7, firstName: 'Ada', lastName: null,
        email: null, phone: null, title: null, notes: null,
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:companyId/contacts/new" element={<ContactForm mode="create" />} />
        <Route path="/companies/:id" element={<div>company-detail</div>} />
      </Routes>,
      '/companies/7/contacts/new',
    );

    fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'Ada' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.getByText('company-detail')).toBeInTheDocument());
    const post = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/companies/7/contacts' && init?.method === 'POST');
    expect(post).toBeDefined();
  });

  it('loads an existing contact, lets you change company, and saves', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 9, companyId: 7, firstName: 'Ada', lastName: 'Lovelace',
        email: 'ada@acme.test', phone: null, title: null, notes: null,
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValueOnce(pagedCompanies([
        { id: 7, name: 'Acme' },
        { id: 8, name: 'Globex' },
      ]))
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 9, companyId: 8, firstName: 'Ada', lastName: 'Lovelace',
        email: 'ada@acme.test', phone: null, title: null, notes: null,
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
      }));
    renderWithProviders(
      <Routes>
        <Route path="/contacts/:id/edit" element={<ContactForm mode="edit" />} />
        <Route path="/companies/:id" element={<div>company-detail</div>} />
      </Routes>,
      '/contacts/9/edit',
    );

    await screen.findByDisplayValue('Ada');
    fireEvent.change(screen.getByLabelText(/^company$/i), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.getByText('company-detail')).toBeInTheDocument());
    const put = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/contacts/9' && init?.method === 'PUT');
    expect(put).toBeDefined();
    expect(JSON.parse(put![1].body as string).companyId).toBe(8);
  });

  it('surfaces the error when save fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 7, name: 'Acme' }]))
      .mockResolvedValueOnce(jsonResponse(400, { message: 'firstName is blank' }));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:companyId/contacts/new" element={<ContactForm mode="create" />} />
      </Routes>,
      '/companies/7/contacts/new',
    );
    fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(screen.getByText(/firstName is blank/i)).toBeInTheDocument());
  });

  it('updates state for every editable field via onChange', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 7, name: 'Acme' }]))
      .mockResolvedValueOnce(jsonResponse(201, {
        id: 1, companyId: 7, firstName: 'Ada', lastName: 'Lovelace',
        email: 'ada@acme.test', phone: '555-0100', title: 'CTO', notes: 'founder',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:companyId/contacts/new" element={<ContactForm mode="create" />} />
        <Route path="/companies/:id" element={<div>company-detail</div>} />
      </Routes>,
      '/companies/7/contacts/new',
    );

    fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: 'Lovelace' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'ada@acme.test' } });
    fireEvent.change(screen.getByLabelText(/^phone$/i), { target: { value: '555-0100' } });
    fireEvent.change(screen.getByLabelText(/^title$/i), { target: { value: 'CTO' } });
    fireEvent.change(screen.getByLabelText(/^notes$/i), { target: { value: 'founder' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.getByText('company-detail')).toBeInTheDocument());

    const post = fetchMock.mock.calls.find(([url, init]) =>
      String(url) === '/api/v1/companies/7/contacts' && init?.method === 'POST');
    const body = JSON.parse(post![1].body as string);
    expect(body).toMatchObject({
      firstName: 'Ada', lastName: 'Lovelace', email: 'ada@acme.test',
      phone: '555-0100', title: 'CTO', notes: 'founder',
    });
  });

  it('shows "Saving…" on the submit button while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedCompanies([{ id: 7, name: 'Acme' }]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:companyId/contacts/new" element={<ContactForm mode="create" />} />
      </Routes>,
      '/companies/7/contacts/new',
    );

    fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'Ada' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    expect(await screen.findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('surfaces the load error when editing a missing contact', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'contact not found' }));
    renderWithProviders(
      <Routes>
        <Route path="/contacts/:id/edit" element={<ContactForm mode="edit" />} />
      </Routes>,
      '/contacts/999/edit',
    );
    await waitFor(() => expect(screen.getByText(/contact not found/i)).toBeInTheDocument());
  });
});
