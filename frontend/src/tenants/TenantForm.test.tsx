import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import TenantForm from './TenantForm';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

describe('TenantForm', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/tenants/new', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('creates a new tenant and navigates to its detail page', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 42, name: 'Acme',
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/new" element={<TenantForm />} />
        <Route path="/tenants/:id" element={<div>tenant-detail</div>} />
      </Routes>,
      '/tenants/new',
    );

    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.getByText('tenant-detail')).toBeInTheDocument());
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ name: 'Acme' }));
  });

  it('loads existing tenant data and updates on save', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, name: 'Old',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 5, name: 'New',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
      }));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/:id/edit" element={<TenantForm />} />
        <Route path="/tenants/:id" element={<div>tenant-detail</div>} />
      </Routes>,
      '/tenants/5/edit',
    );

    const nameField = await screen.findByDisplayValue('Old');
    fireEvent.change(nameField, { target: { value: 'New' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.getByText('tenant-detail')).toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('PUT');
  });

  it('shows the API error message when create fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(409, { message: 'tenant name already taken' }));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/new" element={<TenantForm />} />
      </Routes>,
      '/tenants/new',
    );
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(screen.getByText(/tenant name already taken/i)).toBeInTheDocument());
  });

  it('shows "Saving…" on the submit button while the mutation is in flight', async () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/new" element={<TenantForm />} />
      </Routes>,
      '/tenants/new',
    );
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'Acme' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(await screen.findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('surfaces the load error when editing a missing tenant', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'tenant not found' }));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/:id/edit" element={<TenantForm />} />
      </Routes>,
      '/tenants/999/edit',
    );
    await waitFor(() => expect(screen.getByText(/tenant not found/i)).toBeInTheDocument());
  });

  it('shows the loading spinner while loading existing tenant data', () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/:id/edit" element={<TenantForm />} />
      </Routes>,
      '/tenants/5/edit',
    );
    expect(document.querySelector('.spinner-border')).toBeInTheDocument();
  });
});
