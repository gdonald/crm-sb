import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import TenantDetailPage from './TenantDetailPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const tenant = {
  id: 5, name: 'Acme',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
};

describe('TenantDetailPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/tenants/5', href: '' });
    vi.stubGlobal('confirm', vi.fn(() => true));
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders tenant details', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, tenant));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
      </Routes>,
      '/tenants/5',
    );
    await screen.findByRole('heading', { name: 'Acme' });
    expect(screen.getAllByText('Acme').length).toBeGreaterThan(0);
  });

  it('does NOT delete when the user cancels the confirm dialog', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, tenant));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
      </Routes>,
      '/tenants/5',
    );
    await screen.findByRole('heading', { name: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('shows the loading spinner while the tenant query is pending', () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
      </Routes>,
      '/tenants/5',
    );
    expect(document.querySelector('.spinner-border')).toBeInTheDocument();
  });

  it('deletes the tenant and navigates to the list page', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, tenant))
      .mockResolvedValueOnce(noContentResponse());
    renderWithProviders(
      <Routes>
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
        <Route path="/tenants" element={<div>tenants-list</div>} />
      </Routes>,
      '/tenants/5',
    );
    await screen.findByRole('heading', { name: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(screen.getByText('tenants-list')).toBeInTheDocument());
  });

  it('shows "Deleting…" on the delete button while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, tenant))
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
      </Routes>,
      '/tenants/5',
    );
    await screen.findByRole('heading', { name: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(await screen.findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('shows the load error when the tenant fetch fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'tenant not found' }));
    renderWithProviders(
      <Routes>
        <Route path="/tenants/:id" element={<TenantDetailPage />} />
      </Routes>,
      '/tenants/5',
    );
    await waitFor(() => expect(screen.getByText(/tenant not found/i)).toBeInTheDocument());
  });
});
