import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormSubmitPage from '../../src/forms/FormSubmitPage';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const formResponse = (overrides: { fields?: unknown[] } = {}) => {
  const fields = overrides.fields ?? [{
    id: 9, fieldTypeId: 1, fieldTypeName: 'text',
    name: 'msg', label: 'Message', placeholder: 'How can we help?', help: 'Be brief', position: 0,
  }];
  return jsonResponse(200, {
    id: 1, name: 'Contact Us', active: true, recordCount: 0,
    groups: fields.length === 0 ? [] : [{
      id: 100, title: null, position: 0,
      rows: [{ id: 200, position: 0, fields }],
    }],
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  });
};

const submitResponse = (values: { id: number; formFieldId: number; value: string }[]) =>
  jsonResponse(201, {
    id: 100, formId: 1, userId: 7,
    values, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  });

describe('FormSubmitPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms/1/new', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders form fields and submits values', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(submitResponse([{ id: 50, formFieldId: 9, value: 'Hello' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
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
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    expect(await screen.findByText(/this form has no fields/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^submit$/i })).toBeDisabled();
  });

  it('shows the API error message when submission fails', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(jsonResponse(400, { message: 'submission rejected' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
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
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    await screen.findByLabelText('Message');
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    expect(await screen.findByRole('button', { name: /submitting/i })).toBeDisabled();
  });

  it('shows a spinner while loading the form', () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    expect(container.querySelector('.spinner-border')).toBeInTheDocument();
  });

  it('surfaces the load error when the form is missing', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { message: 'form not found' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    expect(await screen.findByText(/form not found/i)).toBeInTheDocument();
  });

  it('renders a field with no help text without breaking', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 1, name: 'F', active: true, recordCount: 0,
      groups: [{
        id: 100, title: null, position: 0,
        rows: [{
          id: 200, position: 0,
          fields: [{
            id: 9, fieldTypeId: 1, fieldTypeName: 'text',
            name: 'a', label: 'A', placeholder: null, help: null, position: 0,
          }],
        }],
      }],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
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
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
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
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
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
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );

    await screen.findByLabelText('I agree');
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 12, value: 'false' }],
    });
  });

  it('renders a textarea field as a textarea and submits its text', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 30, fieldTypeId: 5, fieldTypeName: 'textarea',
          name: 'bio', label: 'Bio', placeholder: 'Tell us…', help: null, position: 0,
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 71, formFieldId: 30, value: 'multi\nline' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );

    const textarea = await screen.findByLabelText('Bio') as HTMLTextAreaElement;
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea).toHaveAttribute('placeholder', 'Tell us…');

    fireEvent.change(textarea, { target: { value: 'multi\nline' } });
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 30, value: 'multi\nline' }],
    });
  });

  it('renders a textarea field with no placeholder', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({
      fields: [{
        id: 31, fieldTypeId: 5, fieldTypeName: 'textarea',
        name: 'bio', label: 'Bio', placeholder: null, help: null, position: 0,
      }],
    }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    const textarea = await screen.findByLabelText('Bio') as HTMLTextAreaElement;
    expect(textarea).not.toHaveAttribute('placeholder');
  });

  it('renders a select field with options and submits the chosen option id', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 40, fieldTypeId: 2, fieldTypeName: 'select',
          name: 'fav', label: 'Favorite', placeholder: 'Pick one', help: null, position: 0,
          options: [
            { id: 401, name: 'Red', position: 0 },
            { id: 402, name: 'Blue', position: 1 },
          ],
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 80, formFieldId: 40, value: '402' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );

    const select = await screen.findByLabelText('Favorite') as HTMLSelectElement;
    expect(select.tagName).toBe('SELECT');
    expect(screen.getByRole('option', { name: /pick one/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Red' })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: '402' } });
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 40, value: '402' }],
    });
  });

  it('submits an empty string when no option is selected on a select', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 41, fieldTypeId: 2, fieldTypeName: 'select',
          name: 'fav', label: 'Favorite', placeholder: null, help: null, position: 0,
          options: [{ id: 411, name: 'Red', position: 0 }],
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 81, formFieldId: 41, value: '' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    await screen.findByLabelText('Favorite');
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 41, value: '' }],
    });
  });

  it('renders a radio field with options and submits the picked id', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 50, fieldTypeId: 3, fieldTypeName: 'radio',
          name: 'pick', label: 'Pick one', placeholder: null, help: null, position: 0,
          options: [
            { id: 501, name: 'Yes', position: 0 },
            { id: 502, name: 'No', position: 1 },
          ],
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 90, formFieldId: 50, value: '501' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );

    const yes = await screen.findByLabelText('Yes');
    expect(yes).toHaveAttribute('type', 'radio');
    fireEvent.click(yes);

    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 50, value: '501' }],
    });
  });

  it('shows "No options." when a radio field has no options', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({
      fields: [{
        id: 51, fieldTypeId: 3, fieldTypeName: 'radio',
        name: 'pick', label: 'Pick one', placeholder: null, help: null, position: 0,
        options: [],
      }],
    }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    expect(await screen.findByText('No options.')).toBeInTheDocument();
  });

  it('renders a checkboxes field, toggles each option, and submits a JSON map', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 60, fieldTypeId: 6, fieldTypeName: 'checkboxes',
          name: 'tops', label: 'Toppings', placeholder: null, help: null, position: 0,
          options: [
            { id: 601, name: 'Cheese', position: 0 },
            { id: 602, name: 'Pepperoni', position: 1 },
          ],
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 100, formFieldId: 60, value: '{"601":1,"602":0}' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );

    const cheese = await screen.findByLabelText('Cheese');
    expect(cheese).toHaveAttribute('type', 'checkbox');
    expect(cheese).not.toBeChecked();
    fireEvent.click(cheese);
    expect(cheese).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    const parsed = JSON.parse(postCall[1].body as string);
    expect(parsed.values).toHaveLength(1);
    expect(parsed.values[0].formFieldId).toBe(60);
    expect(JSON.parse(parsed.values[0].value)).toEqual({ 601: 1, 602: 0 });
  });

  it('toggles a checkboxes option off and submits 0 for it', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 61, fieldTypeId: 6, fieldTypeName: 'checkboxes',
          name: 'tops', label: 'Toppings', placeholder: null, help: null, position: 0,
          options: [{ id: 611, name: 'Cheese', position: 0 }],
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 101, formFieldId: 61, value: '{"611":0}' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );

    const cheese = await screen.findByLabelText('Cheese');
    fireEvent.click(cheese);
    fireEvent.click(cheese);
    expect(cheese).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    const parsed = JSON.parse(postCall[1].body as string);
    expect(JSON.parse(parsed.values[0].value)).toEqual({ 611: 0 });
  });

  it('shows "No options." when a checkboxes field has no options', async () => {
    fetchMock.mockResolvedValueOnce(formResponse({
      fields: [{
        id: 62, fieldTypeId: 6, fieldTypeName: 'checkboxes',
        name: 'tops', label: 'Toppings', placeholder: null, help: null, position: 0,
        options: [],
      }],
    }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    expect(await screen.findByText('No options.')).toBeInTheDocument();
  });

  it('renders a group title and divider when the group has a title', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 1, name: 'Titled', active: true, recordCount: 0,
      groups: [{
        id: 100, title: 'About You', position: 0,
        rows: [{
          id: 200, position: 0,
          fields: [{
            id: 9, fieldTypeId: 1, fieldTypeName: 'text',
            name: 'msg', label: 'Message', placeholder: null, help: null, position: 0,
          }],
        }],
      }],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    expect(await screen.findByRole('heading', { level: 6, name: /about you/i })).toBeInTheDocument();
  });

  it('skips empty rows in the submit form', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 1, name: 'Mixed', active: true, recordCount: 0,
      groups: [{
        id: 100, title: null, position: 0,
        rows: [
          { id: 200, position: 0, fields: [] },
          {
            id: 201, position: 1,
            fields: [{
              id: 9, fieldTypeId: 1, fieldTypeName: 'text',
              name: 'msg', label: 'Message', placeholder: null, help: null, position: 0,
            }],
          },
        ],
      }],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );
    expect(await screen.findByLabelText('Message')).toBeInTheDocument();
  });

  it('renders a number field as a number input and submits the value', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 70, fieldTypeId: 8, fieldTypeName: 'number',
          name: 'age', label: 'Age', placeholder: null, help: null, position: 0,
        }],
      }))
      .mockResolvedValueOnce(submitResponse([{ id: 110, formFieldId: 70, value: '42' }]));

    renderWithProviders(
      <Routes><Route path="/forms/:id/new" element={<FormSubmitPage />} /></Routes>,
      '/forms/1/new',
    );

    const input = await screen.findByLabelText('Age');
    expect(input).toHaveAttribute('type', 'number');

    fireEvent.change(input, { target: { value: '42' } });
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }));
    await waitFor(() => expect(screen.getByText(/submission saved/i)).toBeInTheDocument());

    const postCall = fetchMock.mock.calls[1];
    expect(JSON.parse(postCall[1].body as string)).toEqual({
      values: [{ formFieldId: 70, value: '42' }],
    });
  });
});
