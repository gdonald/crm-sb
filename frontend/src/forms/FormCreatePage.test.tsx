import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormCreatePage from './FormCreatePage';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const fieldTypesResponse = () => jsonResponse(200, [{ id: 1, name: 'text' }]);

describe('FormCreatePage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms/new', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('creates a form with one text field and navigates to its detail page', async () => {
    fetchMock
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(201, {
        id: 42, uuid: 'u', name: 'Contact Us', active: true,
        fields: [{
          id: 9, uuid: 'fu', fieldTypeId: 1, fieldTypeName: 'text',
          name: 'msg', label: 'Msg', placeholder: null, help: null, position: 0,
        }],
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }));
    renderWithProviders(
      <Routes>
        <Route path="/forms/new" element={<FormCreatePage />} />
        <Route path="/forms/:id" element={<div>form-detail</div>} />
      </Routes>,
      '/forms/new',
    );

    await screen.findByLabelText(/^name$/i);

    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'Contact Us' } });
    fireEvent.click(screen.getByRole('button', { name: /\+ add field/i }));

    fireEvent.change(screen.getByLabelText(/^name$/i, { selector: '#field-0-name' }), { target: { value: 'msg' } });
    fireEvent.change(screen.getByLabelText(/^label$/i), { target: { value: 'Message' } });
    fireEvent.change(screen.getByLabelText(/^placeholder$/i), { target: { value: 'How can we help?' } });
    fireEvent.change(screen.getByLabelText(/^help text$/i), { target: { value: 'Tell us more' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.getByText('form-detail')).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(postCall[1].method).toBe('POST');
    const body = JSON.parse(postCall[1].body as string);
    expect(body.name).toBe('Contact Us');
    expect(body.fields).toHaveLength(1);
    expect(body.fields[0]).toMatchObject({
      fieldTypeId: 1, name: 'msg', label: 'Message',
      placeholder: 'How can we help?', help: 'Tell us more',
    });
  });

  it('omits empty placeholder and help in submitted body', async () => {
    fetchMock
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(201, {
        id: 1, uuid: 'u', name: 'F', active: true, fields: [],
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }));
    renderWithProviders(
      <Routes>
        <Route path="/forms/new" element={<FormCreatePage />} />
        <Route path="/forms/:id" element={<div>ok</div>} />
      </Routes>,
      '/forms/new',
    );

    await screen.findByLabelText(/^name$/i);
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'F' } });
    fireEvent.click(screen.getByRole('button', { name: /\+ add field/i }));
    fireEvent.change(screen.getByLabelText(/^name$/i, { selector: '#field-0-name' }), { target: { value: 'a' } });
    fireEvent.change(screen.getByLabelText(/^label$/i), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(screen.getByText('ok')).toBeInTheDocument());
    const body = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(body.fields[0].placeholder).toBeUndefined();
    expect(body.fields[0].help).toBeUndefined();
  });

  it('lets the user remove a field row', async () => {
    fetchMock.mockResolvedValueOnce(fieldTypesResponse());
    renderWithProviders(
      <Routes><Route path="/forms/new" element={<FormCreatePage />} /></Routes>,
      '/forms/new',
    );
    await screen.findByLabelText(/^name$/i);
    fireEvent.click(screen.getByRole('button', { name: /\+ add field/i }));
    expect(screen.getByText(/^field 1$/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /remove field 1/i }));
    expect(screen.queryByText(/^field 1$/i)).not.toBeInTheDocument();
    expect(screen.getByText(/no fields yet/i)).toBeInTheDocument();
  });

  it('shows the API error message when create fails', async () => {
    fetchMock
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(409, { message: 'form name already exists' }));
    renderWithProviders(
      <Routes><Route path="/forms/new" element={<FormCreatePage />} /></Routes>,
      '/forms/new',
    );
    await screen.findByLabelText(/^name$/i);
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'Dup' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(screen.getByText(/form name already exists/i)).toBeInTheDocument());
  });

  it('shows "Saving…" on the submit button while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes><Route path="/forms/new" element={<FormCreatePage />} /></Routes>,
      '/forms/new',
    );
    await screen.findByLabelText(/^name$/i);
    fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'F' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(await screen.findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('shows a spinner while loading field types', () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderWithProviders(
      <Routes><Route path="/forms/new" element={<FormCreatePage />} /></Routes>,
      '/forms/new',
    );
    expect(container.querySelector('.spinner-border')).toBeInTheDocument();
  });

  it('updates only the targeted row when there are multiple fields', async () => {
    fetchMock.mockResolvedValueOnce(fieldTypesResponse());
    renderWithProviders(
      <Routes><Route path="/forms/new" element={<FormCreatePage />} /></Routes>,
      '/forms/new',
    );
    await screen.findByLabelText(/^name$/i);
    const addBtn = screen.getByRole('button', { name: /\+ add field/i });
    fireEvent.click(addBtn);
    fireEvent.click(addBtn);

    const row0Name = screen.getByLabelText(/^name$/i, { selector: '#field-0-name' }) as HTMLInputElement;
    const row1Name = screen.getByLabelText(/^name$/i, { selector: '#field-1-name' }) as HTMLInputElement;
    fireEvent.change(row0Name, { target: { value: 'first' } });
    expect(row0Name.value).toBe('first');
    expect(row1Name.value).toBe('');
  });

  it('updates the field type when the select is changed', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, [
      { id: 1, name: 'text' }, { id: 2, name: 'number' },
    ]));
    renderWithProviders(
      <Routes><Route path="/forms/new" element={<FormCreatePage />} /></Routes>,
      '/forms/new',
    );
    await screen.findByLabelText(/^name$/i);
    fireEvent.click(screen.getByRole('button', { name: /\+ add field/i }));
    const select = screen.getByLabelText(/^type$/i) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: '2' } });
    expect(select.value).toBe('2');
  });

  it('shows an error if field types fail to load', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'types boom' }));
    renderWithProviders(
      <Routes><Route path="/forms/new" element={<FormCreatePage />} /></Routes>,
      '/forms/new',
    );
    expect(await screen.findByText(/types boom/i)).toBeInTheDocument();
  });
});
