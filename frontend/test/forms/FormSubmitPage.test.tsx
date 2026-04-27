import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormSubmitPage from '../../src/forms/FormSubmitPage';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const formResponse = (overrides: { fields?: unknown[] } = {}) => jsonResponse(200, {
  id: 1, name: 'Contact Us', active: true,
  fields: overrides.fields ?? [{
    id: 9, fieldTypeId: 1, fieldTypeName: 'text',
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
      id: 1, name: 'F', active: true,
      fields: [{
        id: 9, fieldTypeId: 1, fieldTypeName: 'text',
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

  it('renders a checkbox field as a checkbox input and submits "true"/"false"', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 11, fieldTypeId: 3, fieldTypeName: 'checkbox',
          name: 'subscribe', label: 'Subscribe to newsletter',
          placeholder: null, help: 'Optional', position: 0,
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 60, formFieldId: 11, value: 'true' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );

    const checkbox = await screen.findByLabelText('Subscribe to newsletter');
    expect(checkbox).toHaveAttribute('type', 'checkbox');
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 11, value: 'true' }],
    });
  });

  it.each([
    { typeName: 'date', inputType: 'date', value: '2026-04-27' },
    { typeName: 'time', inputType: 'time', value: '14:30' },
    { typeName: 'datetime', inputType: 'datetime-local', value: '2026-04-27T14:30' },
    { typeName: 'email', inputType: 'email', value: 'jane@example.com' },
    { typeName: 'url', inputType: 'url', value: 'https://example.com' },
    { typeName: 'color', inputType: 'color', value: '#ff8800' },
  ])('renders a $typeName field as a $inputType input and submits the value', async ({ typeName, inputType, value }) => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 21, fieldTypeId: 7, fieldTypeName: typeName,
          name: 'when', label: 'When',
          placeholder: null, help: null, position: 0,
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 70, formFieldId: 21, value }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );

    const input = await screen.findByLabelText('When');
    expect(input).toHaveAttribute('type', inputType);

    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 21, value }],
    });
  });

  it('submits "false" for an unchecked checkbox field', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 12, fieldTypeId: 3, fieldTypeName: 'checkbox',
          name: 'agree', label: 'I agree',
          placeholder: null, help: null, position: 0,
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 61, formFieldId: 12, value: 'false' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/submit" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/submit',
    );

    await screen.findByLabelText('I agree');
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 12, value: 'false' }],
    });
  });
});
