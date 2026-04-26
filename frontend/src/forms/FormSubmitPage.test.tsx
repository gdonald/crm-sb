import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormSubmitPage from './FormSubmitPage';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const formResponse = (overrides: { fields?: unknown[] } = {}) => jsonResponse(200, {
  id: 1, uuid: 'u', name: 'Contact Us', active: true,
  fields: overrides.fields ?? [{
    id: 9, uuid: 'fu', fieldTypeId: 1, fieldTypeName: 'text',
    name: 'msg', label: 'Message', placeholder: 'How can we help?', help: 'Be brief', position: 0,
  }],
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
});

const submitResponse = (values: { id: number; formFieldId: number; value: string }[]) =>
  jsonResponse(201, {
    id: 100, formId: 1, userId: 7,
    values, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  });

describe('FormSubmitPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms/1/submit', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders form fields and submits values', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(submitResponse([{ id: 50, formFieldId: 9, value: 'Hello' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );

    const input = await screen.findByLabelText('Message');
    expect(input).toHaveAttribute('placeholder', 'How can we help?');
    expect(screen.getByText('Be brief')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));

    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(postCall[0]).toBe('/api/v1/forms/1/records');
    expect(postCall[1].method).toBe('POST');
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 9, value: 'Hello' }],
    });
  });

  it('shows a warning and disables submit when the form has no fields', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({ fields: [] }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );
    expect(await screen.findByText(/this form has no fields/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^submit$/i })).toBeDisabled();
  });

  it('shows the API error message when submission fails', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(jsonResponse(400, { message: 'submission rejected' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );
    await screen.findByLabelText('Message');
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    expect(await screen.findByText(/submission rejected/i)).toBeInTheDocument();
  });

  it('shows "Submitting…" while the mutation is in flight', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockReturnValueOnce(new Promise(() => {}));
    renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );
    await screen.findByLabelText('Message');
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    expect(await screen.findByRole('button', { name: /submitting/i })).toBeDisabled();
  });

  it('shows a spinner while loading the form', () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );
    expect(container.querySelector('.spinner-border')).toBeInTheDocument();
  });

  it('surfaces the load error when the form is missing', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'form not found' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );
    expect(await screen.findByText(/form not found/i)).toBeInTheDocument();
  });

  it('renders a field with no help text without breaking', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 1, uuid: 'u', name: 'F', active: true,
      fields: [{
        id: 9, uuid: 'fu', fieldTypeId: 1, fieldTypeName: 'text',
        name: 'a', label: 'A', placeholder: null, help: null, position: 0,
      }],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );
    const input = await screen.findByLabelText('A');
    expect(input).not.toHaveAttribute('placeholder');
  });
});
