import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormDetailPage from './FormDetailPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const formResponse = (overrides: { fields?: unknown[] } = {}) => jsonResponse(200, {
  id: 1, uuid: 'abc-uuid', name: 'Contact Us', active: true,
  fields: overrides.fields ?? [{
    id: 9, uuid: 'fu', fieldTypeId: 1, fieldTypeName: 'text',
    name: 'msg', label: 'Message', placeholder: null, help: null, position: 0,
  }],
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
});

describe('FormDetailPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms/1', href: '' });
    fetchMock.mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders form details and its fields', async () => {
    fetchMock.mockResolvedValueOnce(formResponse());
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    expect(await screen.findByRole('heading', { name: 'Contact Us' })).toBeInTheDocument();
    expect(screen.getByText('abc-uuid')).toBeInTheDocument();
    expect(screen.getByText('Message')).toBeInTheDocument();
    expect(screen.getByText('text')).toBeInTheDocument();
  });

  it('shows empty state when the form has no fields', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({ fields: [] }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    expect(await screen.findByText(/no fields on this form/i)).toBeInTheDocument();
  });

  it('deletes the form and navigates back to the list', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(noContentResponse());
    renderWithProviders(
      <Routes>
        <Route path="/forms/:id" element={<FormDetailPage />} />
        <Route path="/forms" element={<div>forms-list</div>} />
      </Routes>,
      '/forms/1',
    );
    await screen.findByRole('heading', { name: 'Contact Us' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(screen.getByText('forms-list')).toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
  });

  it('does not delete if the user cancels the confirm', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    fetchMock.mockResolvedValueOnce(formResponse());
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    await screen.findByRole('heading', { name: 'Contact Us' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('renders an inactive form status', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 1, uuid: 'u', name: 'F', active: false, fields: [],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    expect(await screen.findByText('Inactive')).toBeInTheDocument();
  });

  it('shows "Deleting…" while delete is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [] }))
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    await screen.findByRole('heading', { name: 'Contact Us' });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(await screen.findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('surfaces the load error when the form is missing', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'form not found' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    expect(await screen.findByText(/form not found/i)).toBeInTheDocument();
  });
});
