import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import CompanyForm from './CompanyForm';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

describe('CompanyForm', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/companies/new', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('creates a new company and navigates to its detail page', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 42, name: 'Acme', domain: null, industry: null, size: null, notes: null,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    renderWithProviders(
      <Routes>
        <Route path="/companies/new" element={<CompanyForm />} />
        <Route path="/companies/:id" element={<div>company-detail</div>} />
      </Routes>,
      '/companies/new',
    );

    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText(/^domain$/i), { target: { value: 'acme.test' } });
    fireEvent.change(screen.getByLabelText(/^industry$/i), { target: { value: 'SaaS' } });
    fireEvent.change(screen.getByLabelText(/^size$/i), { target: { value: '10-50' } });
    fireEvent.change(screen.getByLabelText(/^notes$/i), { target: { value: 'lead' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.getByText('company-detail')).toBeInTheDocument());
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  });

  it('loads existing company data and updates on save', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, name: 'Old', domain: 'old.test', industry: '', size: '', notes: '',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, name: 'New', domain: 'old.test', industry: '', size: '', notes: '',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
      }));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id/edit" element={<CompanyForm />} />
        <Route path="/companies/:id" element={<div>company-detail</div>} />
      </Routes>,
      '/companies/5/edit',
    );

    const nameField = await screen.findByDisplayValue('Old');
    fireEvent.change(nameField, { target: { value: 'New' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.getByText('company-detail')).toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('PUT');
  });

  it('shows the API error message when create fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { message: 'name is blank' }));
    renderWithProviders(
      <Routes>
        <Route path="/companies/new" element={<CompanyForm />} />
      </Routes>,
      '/companies/new',
    );
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(screen.getByText(/name is blank/i)).toBeInTheDocument());
  });

  it('shows "Saving…" on the submit button while the mutation is in flight', async () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes>
        <Route path="/companies/new" element={<CompanyForm />} />
      </Routes>,
      '/companies/new',
    );
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(await screen.findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('surfaces the load error when editing a missing company', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'company not found' }));
    renderWithProviders(
      <Routes>
        <Route path="/companies/:id/edit" element={<CompanyForm />} />
      </Routes>,
      '/companies/999/edit',
    );
    await waitFor(() => expect(screen.getByText(/company not found/i)).toBeInTheDocument());
  });
});
