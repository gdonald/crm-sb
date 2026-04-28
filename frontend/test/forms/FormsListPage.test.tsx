import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes, useParams } from 'react-router-dom';
import FormsListPage from '../../src/forms/FormsListPage';
import { jsonResponse, renderWithProviders } from '../test-utils';

function EditStub() {
  const { id } = useParams<{ id: string }>();
  return <div>edit-page-{id}</div>;
}

const fetchMock = vi.fn();

function pagedForms(
  content: { id: number; name: string; active?: boolean; recordCount?: number }[],
  totalPages = 1,
) {
  return jsonResponse(200, {
    content: content.map((f) => ({
      id: f.id, name: f.name, active: f.active ?? true,
      recordCount: f.recordCount ?? 0,
      fields: [],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    })),
    page: { size: 20, number: 0, totalElements: content.length, totalPages },
  });
}

describe('FormsListPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders forms returned from the API', async () => {
    fetchMock.mockResolvedValueOnce(pagedForms([
      { id: 1, name: 'Contact Us', recordCount: 3 },
      { id: 2, name: 'Survey', active: false, recordCount: 0 },
    ]));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    expect(await screen.findByRole('link', { name: 'Contact Us' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Survey' })).toBeInTheDocument();
    expect(screen.getByText('Inactive')).toBeInTheDocument();

    const fillOutLinks = screen.getAllByRole('link', { name: /fill out/i });
    expect(fillOutLinks).toHaveLength(2);
    expect(fillOutLinks[0]).toHaveAttribute('href', '/forms/1/submit');

    const recordsLinks = screen.getAllByRole('link', { name: /records \(/i });
    expect(recordsLinks).toHaveLength(2);
    expect(recordsLinks[0]).toHaveTextContent('Records (3)');
    expect(recordsLinks[0]).toHaveAttribute('href', '/forms/1/records');
    expect(recordsLinks[1]).toHaveTextContent('Records (0)');
  });

  it('shows empty state when no forms are returned', async () => {
    fetchMock.mockResolvedValueOnce(pagedForms([]));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    expect(await screen.findByText(/no forms yet/i)).toBeInTheDocument();
  });

  it('shows error alert when the list query fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'kaboom' }));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    expect(await screen.findByText(/kaboom/i)).toBeInTheDocument();
  });

  it('paginates with Next/Prev buttons when there are multiple pages', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(pagedForms([{ id: 1, name: 'A' }], 3)));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    await screen.findByRole('link', { name: 'A' });

    const activePage = () => document.querySelector('.page-item.active')?.textContent?.trim() ?? '';
    expect(activePage()).toMatch(/^1\s*\/\s*3/);

    const next = () => screen.getByRole('list').querySelectorAll('.page-link')[2] as HTMLElement;
    const prev = () => screen.getByRole('list').querySelectorAll('.page-link')[0] as HTMLElement;

    fireEvent.click(next());
    await waitFor(() => expect(activePage()).toMatch(/^2\s*\/\s*3/));

    fireEvent.click(prev());
    await waitFor(() => expect(activePage()).toMatch(/^1\s*\/\s*3/));
  });

  it('opens a modal, creates a form, and navigates to its edit page', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedForms([]))
      .mockResolvedValueOnce(jsonResponse(201, {
        id: 42, name: 'New Form', active: false, recordCount: 0, fields: [],
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }));

    renderWithProviders(
      <Routes>
        <Route path="/forms" element={<FormsListPage />} />
        <Route path="/forms/:id/edit" element={<EditStub />} />
      </Routes>,
      '/forms',
    );
    await screen.findByText(/no forms yet/i);

    fireEvent.click(screen.getByRole('button', { name: /new form/i }));
    const modalNameInput = await screen.findByLabelText(/^name$/i);
    fireEvent.change(modalNameInput, { target: { value: 'New Form' } });
    fireEvent.click(screen.getByRole('button', { name: /^create$/i }));

    await waitFor(() => expect(screen.getByText(/^edit-page-42$/)).toBeInTheDocument());
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/forms');
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body as string)).toEqual({ name: 'New Form' });
  });

  it('shows a validation error when the modal name is blank', async () => {
    fetchMock.mockResolvedValueOnce(pagedForms([]));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    await screen.findByText(/no forms yet/i);
    fireEvent.click(screen.getByRole('button', { name: /new form/i }));
    fireEvent.click(screen.getByRole('button', { name: /^create$/i }));
    expect(await screen.findByText(/name is required/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces a server error when create fails', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedForms([]))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'form name already exists' }));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    await screen.findByText(/no forms yet/i);
    fireEvent.click(screen.getByRole('button', { name: /new form/i }));
    fireEvent.change(await screen.findByLabelText(/^name$/i), { target: { value: 'Duplicate' } });
    fireEvent.click(screen.getByRole('button', { name: /^create$/i }));
    expect(await screen.findByText(/form name already exists/i)).toBeInTheDocument();
  });

  it('shows "Creating…" while the create mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(pagedForms([]))
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    await screen.findByText(/no forms yet/i);
    fireEvent.click(screen.getByRole('button', { name: /new form/i }));
    fireEvent.change(await screen.findByLabelText(/^name$/i), { target: { value: 'Pending' } });
    fireEvent.click(screen.getByRole('button', { name: /^create$/i }));
    expect(await screen.findByRole('button', { name: /creating/i })).toBeDisabled();
  });

  it('closes the modal when Cancel is clicked', async () => {
    fetchMock.mockResolvedValueOnce(pagedForms([]));
    renderWithProviders(
      <Routes><Route path="/forms" element={<FormsListPage />} /></Routes>,
      '/forms',
    );
    await screen.findByText(/no forms yet/i);
    fireEvent.click(screen.getByRole('button', { name: /new form/i }));
    await screen.findByLabelText(/^name$/i);
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByLabelText(/^name$/i)).not.toBeInTheDocument());
  });
});

