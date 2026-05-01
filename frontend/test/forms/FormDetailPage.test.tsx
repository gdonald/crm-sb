import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormDetailPage from '../../src/forms/FormDetailPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

function formResponse(overrides: { fields?: unknown[]; active?: boolean; name?: string } = {}) {
  const fields = overrides.fields ?? [{
    id: 9, fieldTypeId: 1, fieldTypeName: 'select',
    name: 'pick', label: 'Pick', placeholder: null, help: null, position: 0,
    options: [{ id: 1, name: 'Red', position: 0 }, { id: 2, name: 'Blue', position: 1 }],
  }];
  return jsonResponse(200, {
    id: 1,
    name: overrides.name ?? 'Contact Us',
    active: overrides.active ?? false,
    recordCount: 0,
    groups: fields.length === 0 ? [] : [{
      id: 100, title: null, position: 0,
      rows: [{ id: 200, position: 0, fields }],
    }],
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  });
}

describe('FormDetailPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms/1', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders form details, fields, and option list', async () => {
    fetchMock.mockResolvedValueOnce(formResponse());
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    expect(await screen.findByRole('heading', { name: /Contact Us/i })).toBeInTheDocument();
    expect(screen.getByText('Pick')).toBeInTheDocument();
    expect(screen.getByText('select')).toBeInTheDocument();
    expect(screen.getByText('Red, Blue')).toBeInTheDocument();
  });

  it('shows empty state when the form has no fields', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({ fields: [] }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    expect(await screen.findByText(/no fields on this form/i)).toBeInTheDocument();
    expect(screen.getByText(/not yet active/i)).toBeInTheDocument();
  });

  it('renders the Edit link when the form is inactive', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({ active: false }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    expect(await screen.findByRole('link', { name: /^edit$/i })).toHaveAttribute('href', '/forms/1/edit');
  });

  it('hides the Edit link when the form is active', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({ active: true }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    await screen.findByRole('button', { name: /deactivate/i });
    expect(screen.queryByRole('link', { name: /^edit$/i })).not.toBeInTheDocument();
  });

  it('activates an inactive form', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ active: false }))
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 1, name: 'Contact Us', active: true, recordCount: 0,
        groups: [], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValue(formResponse({ active: true }));

    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    fireEvent.click(await screen.findByRole('button', { name: /activate/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /activate/i }));

    await waitFor(() => {
      expect(fetchMock.mock.calls[1][1].method).toBe('PATCH');
      expect(JSON.parse(fetchMock.mock.calls[1][1].body as string)).toEqual({ active: true });
    });
  });

  it('deactivates an active form', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ active: true }))
      .mockResolvedValueOnce(jsonResponse(200, {
        id: 1, name: 'Contact Us', active: false, recordCount: 0,
        groups: [], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }))
      .mockResolvedValue(formResponse({ active: false }));

    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    fireEvent.click(await screen.findByRole('button', { name: /deactivate/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /deactivate/i }));
    await waitFor(() => {
      expect(JSON.parse(fetchMock.mock.calls[1][1].body as string)).toEqual({ active: false });
    });
  });

  it('shows an error if activation fails', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ active: false }))
      .mockResolvedValueOnce(jsonResponse(500, { message: 'oops' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    fireEvent.click(await screen.findByRole('button', { name: /activate/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /activate/i }));
    expect(await screen.findByText(/oops/i)).toBeInTheDocument();
  });

  it('cancels the activate confirmation without calling the API', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({ active: false }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    fireEvent.click(await screen.findByRole('button', { name: /activate/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.filter((c) => c[1]?.method === 'PATCH')).toHaveLength(0);
  });

  it('closes the activate modal when the close-X button is clicked', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({ active: false }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    fireEvent.click(await screen.findByRole('button', { name: /activate/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /close/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows "Saving…" while activate is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ active: false }))
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    fireEvent.click(await screen.findByRole('button', { name: /activate/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^activate$/i }));
    expect(await within(dialog).findByRole('button', { name: /saving/i })).toBeDisabled();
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
    await screen.findByRole('heading', { name: /Contact Us/i });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    const confirmDeleteBtn = within(dialog).getByRole('button', { name: /^delete$/i });
    expect(confirmDeleteBtn).toBeDisabled();
    fireEvent.click(within(dialog).getByLabelText(/i understand/i));
    expect(confirmDeleteBtn).toBeEnabled();
    fireEvent.click(confirmDeleteBtn);
    await waitFor(() => expect(screen.getByText('forms-list')).toBeInTheDocument());
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
  });

  it('resets the acknowledge checkbox after closing and reopening the delete modal', async () => {
    fetchMock.mockResolvedValue(formResponse());
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    await screen.findByRole('heading', { name: /Contact Us/i });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    let dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText(/i understand/i));
    expect(within(dialog).getByRole('button', { name: /^delete$/i })).toBeEnabled();
    fireEvent.click(within(dialog).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/i understand/i)).not.toBeChecked();
    expect(within(dialog).getByRole('button', { name: /^delete$/i })).toBeDisabled();
  });

  it('does not delete if the user cancels the confirmation', async () => {
    fetchMock.mockResolvedValueOnce(formResponse());
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    await screen.findByRole('heading', { name: /Contact Us/i });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces an error in the delete modal when the request fails', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(jsonResponse(500, { message: 'cannot delete' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    await screen.findByRole('heading', { name: /Contact Us/i });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText(/i understand/i));
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));
    expect(await within(dialog).findByText(/cannot delete/i)).toBeInTheDocument();
  });

  it('shows "Deleting…" while delete is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [] }))
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    await screen.findByRole('heading', { name: /Contact Us/i });
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText(/i understand/i));
    fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));
    expect(await within(dialog).findByRole('button', { name: /deleting/i })).toBeDisabled();
  });

  it('surfaces the load error when the form is missing', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'form not found' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    expect(await screen.findByText(/form not found/i)).toBeInTheDocument();
  });

  it('renders empty placeholders for fields without options/placeholder/help', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({
      fields: [{
        id: 9, fieldTypeId: 1, fieldTypeName: 'text',
        name: 'msg', label: 'Message', placeholder: null, help: null, position: 0,
        options: [],
      }],
    }));
    renderWithProviders(
      <Routes><Route path="/forms/:id" element={<FormDetailPage />} /></Routes>,
      '/forms/1',
    );
    await screen.findByRole('heading', { name: /Contact Us/i });
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
  });
});
