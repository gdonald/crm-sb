import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormEditPage from '../../src/forms/FormEditPage';
import { jsonResponse, noContentResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

interface RawField {
  id: number;
  fieldTypeId: number;
  fieldTypeName: string;
  name: string;
  label: string;
  placeholder: string | null;
  help: string | null;
  position: number;
  options: { id: number; name: string; position: number }[];
}

function makeField(o: Partial<RawField> = {}): RawField {
  return {
    id: o.id ?? 9,
    fieldTypeId: o.fieldTypeId ?? 1,
    fieldTypeName: o.fieldTypeName ?? 'text',
    name: o.name ?? 'msg',
    label: o.label ?? 'Message',
    placeholder: o.placeholder ?? null,
    help: o.help ?? null,
    position: o.position ?? 0,
    options: o.options ?? [],
  };
}

function formResponse(o: { active?: boolean; fields?: RawField[]; name?: string } = {}) {
  return jsonResponse(200, {
    id: 1,
    name: o.name ?? 'My Form',
    active: o.active ?? false,
    recordCount: 0,
    fields: o.fields ?? [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  });
}

const fieldTypesResponse = () => jsonResponse(200, [
  { id: 1, name: 'text' },
  { id: 2, name: 'select' },
  { id: 3, name: 'radio' },
  { id: 4, name: 'checkbox' },
  { id: 5, name: 'textarea' },
  { id: 6, name: 'date' },
]);

function renderEdit() {
  return renderWithProviders(
    <Routes>
      <Route path="/forms/:id/edit" element={<FormEditPage />} />
      <Route path="/forms/:id" element={<div>detail-page</div>} />
    </Routes>,
    '/forms/1/edit',
  );
}

describe('FormEditPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms/1/edit', href: '' });
    vi.stubGlobal('confirm', vi.fn(() => true));
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('redirects to detail when the form is active', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ active: true }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    expect(await screen.findByText(/detail-page/)).toBeInTheDocument();
  });

  it('shows a load error when the form fetch fails', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(500, { message: 'fetch failed' }))
      .mockResolvedValue(fieldTypesResponse());
    renderEdit();
    expect(await screen.findByText(/fetch failed/)).toBeInTheDocument();
  });

  it('shows a load error when the field-types fetch fails', async () => {
    fetchMock
      .mockResolvedValue(formResponse());
    fetchMock.mockResolvedValueOnce(formResponse());
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'types failed' }));
    renderEdit();
    expect(await screen.findByText(/types failed/)).toBeInTheDocument();
  });

  it('renders empty state and the add-field panel', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    expect(await screen.findByText(/no fields yet/i)).toBeInTheDocument();
    expect(screen.getByText(/add a field to see the preview/i)).toBeInTheDocument();
  });

  async function findFormNameInput(): Promise<HTMLInputElement> {
    await screen.findByText(/^edit form$/i);
    return document.querySelector('#form-name') as HTMLInputElement;
  }

  it('saves form name on blur when changed', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ name: 'Old' }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(formResponse({ name: 'New' }))
      .mockResolvedValue(formResponse({ name: 'New' }));

    renderEdit();
    const nameInput = await findFormNameInput();
    fireEvent.change(nameInput, { target: { value: 'New' } });
    fireEvent.blur(nameInput);
    await waitFor(() => {
      const patchCall = fetchMock.mock.calls.find((c) => c[1]?.method === 'PATCH');
      expect(patchCall).toBeTruthy();
      expect(JSON.parse(patchCall![1].body as string)).toEqual({ name: 'New' });
    });
  });

  it('does not save the form name when blurring with an unchanged value', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ name: 'Same' }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    const nameInput = await findFormNameInput();
    fireEvent.blur(nameInput);
    expect(fetchMock.mock.calls.find((c) => c[1]?.method === 'PATCH')).toBeUndefined();
  });

  it('reverts an empty name on blur', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ name: 'Real' }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    const nameInput = await findFormNameInput();
    fireEvent.change(nameInput, { target: { value: '' } });
    fireEvent.blur(nameInput);
    await waitFor(() => expect(nameInput.value).toBe('Real'));
  });

  it('surfaces an error when name save fails', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ name: 'A' }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(409, { message: 'name conflict' }));
    renderEdit();
    const nameInput = await findFormNameInput();
    fireEvent.change(nameInput, { target: { value: 'B' } });
    fireEvent.blur(nameInput);
    expect(await screen.findByText(/name conflict/i)).toBeInTheDocument();
  });

  it('adds a new field via the add panel', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(201, makeField({ id: 9, name: 'a', label: 'A' })))
      .mockResolvedValue(formResponse({ fields: [makeField({ id: 9, name: 'a', label: 'A' })] }));

    renderEdit();
    await screen.findByText(/no fields yet/i);

    fireEvent.change(screen.getByLabelText(/^name$/i, { selector: '#add-field-name' }), { target: { value: 'a' } });
    fireEvent.change(screen.getByLabelText(/^label$/i, { selector: '#add-field-label' }), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /add field/i }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find((c) => c[1]?.method === 'POST' && c[0] === '/api/v1/forms/1/fields');
      expect(post).toBeTruthy();
      expect(JSON.parse(post![1].body as string)).toEqual({
        fieldTypeId: 1, name: 'a', label: 'A', placeholder: '', help: '',
      });
    });
  });

  it('disables the add-field button when name or label is blank', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    await screen.findByText(/no fields yet/i);
    expect(screen.getByRole('button', { name: /add field/i })).toBeDisabled();
  });

  it('lets the user pick a different type in the add panel', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(201, makeField({ id: 9, fieldTypeId: 2, fieldTypeName: 'select', name: 'pick', label: 'Pick' })))
      .mockResolvedValue(formResponse({ fields: [makeField({ id: 9, fieldTypeId: 2, fieldTypeName: 'select', name: 'pick', label: 'Pick' })] }));

    renderEdit();
    await screen.findByText(/no fields yet/i);
    const typeSelect = document.querySelector('#add-field-type') as HTMLSelectElement;
    fireEvent.change(typeSelect, { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/^name$/i, { selector: '#add-field-name' }), { target: { value: 'pick' } });
    fireEvent.change(screen.getByLabelText(/^label$/i, { selector: '#add-field-label' }), { target: { value: 'Pick' } });
    fireEvent.click(screen.getByRole('button', { name: /^add field$/i }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields' && c[1]?.method === 'POST');
      expect(post).toBeTruthy();
      expect(JSON.parse(post![1].body as string).fieldTypeId).toBe(2);
    });
  });

  it('shows an error when add-field fails', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(500, { message: 'cannot add' }));
    renderEdit();
    await screen.findByText(/no fields yet/i);
    fireEvent.change(screen.getByLabelText(/^name$/i, { selector: '#add-field-name' }), { target: { value: 'a' } });
    fireEvent.change(screen.getByLabelText(/^label$/i, { selector: '#add-field-label' }), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /^add field$/i }));
    expect(await screen.findByText(/cannot add/i)).toBeInTheDocument();
  });

  async function findFieldLabelInput(fieldId: number): Promise<HTMLInputElement> {
    await screen.findByText(`Field ${fieldId === 9 ? 1 : fieldId}`); // ensure rendered
    return document.querySelector(`#field-${fieldId}-label`) as HTMLInputElement;
  }

  it('saves a field name on blur when changed', async () => {
    const field = makeField({ id: 9, name: 'old' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(200, { ...field, name: 'newname' }))
      .mockResolvedValue(formResponse({ fields: [{ ...field, name: 'newname' }] }));

    renderEdit();
    await screen.findByText(/^edit form$/i);
    const nameInput = document.querySelector('#field-9-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'newname' } });
    fireEvent.blur(nameInput);
    await waitFor(() => {
      const patch = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9' && c[1]?.method === 'PATCH');
      expect(patch).toBeTruthy();
      expect(JSON.parse(patch![1].body as string)).toEqual({ name: 'newname' });
    });
  });

  it('reverts a blank field name on blur', async () => {
    const field = makeField({ id: 9, name: 'real' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    await screen.findByText(/^edit form$/i);
    const nameInput = document.querySelector('#field-9-name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: '' } });
    fireEvent.blur(nameInput);
    await waitFor(() => expect(nameInput.value).toBe('real'));
  });

  it('saves a field label on blur when changed', async () => {
    const field = makeField({ id: 9, label: 'Old Label' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(200, { ...field, label: 'New Label' }))
      .mockResolvedValue(formResponse({ fields: [{ ...field, label: 'New Label' }] }));

    renderEdit();
    const labelInput = await findFieldLabelInput(9);
    fireEvent.change(labelInput, { target: { value: 'New Label' } });
    fireEvent.blur(labelInput);
    await waitFor(() => {
      const patch = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9' && c[1]?.method === 'PATCH');
      expect(patch).toBeTruthy();
      expect(JSON.parse(patch![1].body as string)).toEqual({ label: 'New Label' });
    });
  });

  it('reverts a blank label on blur', async () => {
    const field = makeField({ id: 9, label: 'Original' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    const labelInput = await findFieldLabelInput(9);
    fireEvent.change(labelInput, { target: { value: '' } });
    fireEvent.blur(labelInput);
    await waitFor(() => expect(labelInput.value).toBe('Original'));
    expect(fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9' && c[1]?.method === 'PATCH')).toBeUndefined();
  });

  it('skips saving when the field value is unchanged', async () => {
    const field = makeField({ id: 9, label: 'X' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    const labelInput = await findFieldLabelInput(9);
    fireEvent.blur(labelInput);
    expect(fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9' && c[1]?.method === 'PATCH')).toBeUndefined();
  });

  it('saves placeholder and help on blur', async () => {
    const field = makeField({ id: 9, placeholder: '', help: '' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(200, { ...field, placeholder: 'p' }))
      .mockResolvedValueOnce(formResponse({ fields: [{ ...field, placeholder: 'p' }] }))
      .mockResolvedValueOnce(jsonResponse(200, { ...field, placeholder: 'p', help: 'h' }))
      .mockResolvedValue(formResponse({ fields: [{ ...field, placeholder: 'p', help: 'h' }] }));

    renderEdit();
    const placeholderInput = await screen.findByLabelText(/placeholder/i);
    fireEvent.change(placeholderInput, { target: { value: 'p' } });
    fireEvent.blur(placeholderInput);
    await waitFor(() => {
      const patch = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9' && c[1]?.method === 'PATCH');
      expect(patch).toBeTruthy();
      expect(JSON.parse(patch![1].body as string)).toEqual({ placeholder: 'p' });
    });

    const helpInput = screen.getByLabelText(/help text/i);
    fireEvent.change(helpInput, { target: { value: 'h' } });
    fireEvent.blur(helpInput);
    await waitFor(() => {
      const patches = fetchMock.mock.calls.filter((c) => c[0] === '/api/v1/forms/1/fields/9' && c[1]?.method === 'PATCH');
      expect(patches.length).toBeGreaterThan(1);
      expect(JSON.parse(patches[patches.length - 1]![1].body as string)).toEqual({ help: 'h' });
    });
  });

  it('changes the field type via select', async () => {
    const field = makeField({ id: 9, fieldTypeId: 1, fieldTypeName: 'text' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(200, { ...field, fieldTypeId: 2, fieldTypeName: 'select' }))
      .mockResolvedValue(formResponse({ fields: [{ ...field, fieldTypeId: 2, fieldTypeName: 'select' }] }));

    renderEdit();
    const typeSelect = await screen.findByLabelText('Type', { selector: `#field-${field.id}-type` });
    fireEvent.change(typeSelect, { target: { value: '2' } });
    await waitFor(() => {
      const patch = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9' && c[1]?.method === 'PATCH');
      expect(patch).toBeTruthy();
      expect(JSON.parse(patch![1].body as string)).toEqual({ fieldTypeId: 2 });
    });
  });

  it('does nothing when the field type is changed to the same value', async () => {
    const field = makeField({ id: 9, fieldTypeId: 1 });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    const typeSelect = await screen.findByLabelText('Type', { selector: `#field-${field.id}-type` });
    fireEvent.change(typeSelect, { target: { value: '1' } });
    expect(fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9' && c[1]?.method === 'PATCH')).toBeUndefined();
  });

  it('deletes a field after confirming', async () => {
    const field = makeField({ id: 9, label: 'X' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(noContentResponse())
      .mockResolvedValue(formResponse({ fields: [] }));

    renderEdit();
    fireEvent.click(await screen.findByLabelText(/delete x/i));
    await waitFor(() => {
      const del = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9' && c[1]?.method === 'DELETE');
      expect(del).toBeTruthy();
    });
  });

  it('does not delete a field if the user cancels confirm', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false));
    const field = makeField({ id: 9, label: 'X' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    fireEvent.click(await screen.findByLabelText(/delete x/i));
    expect(fetchMock.mock.calls.find((c) => c[1]?.method === 'DELETE')).toBeUndefined();
  });

  it('shows an error when field delete fails', async () => {
    const field = makeField({ id: 9, label: 'X' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(409, { message: 'has records' }));
    renderEdit();
    fireEvent.click(await screen.findByLabelText(/delete x/i));
    expect(await screen.findByText(/has records/i)).toBeInTheDocument();
  });

  it('moves a field up and down', async () => {
    const a = makeField({ id: 1, name: 'a', label: 'A', position: 0 });
    const b = makeField({ id: 2, name: 'b', label: 'B', position: 1 });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [a, b] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(200, { id: 1, name: 'My Form', active: false, recordCount: 0, fields: [b, a], createdAt: 'x', updatedAt: 'x' }))
      .mockResolvedValue(jsonResponse(200, { id: 1, name: 'My Form', active: false, recordCount: 0, fields: [b, a], createdAt: 'x', updatedAt: 'x' }));

    renderEdit();
    fireEvent.click(await screen.findByLabelText(/move b up/i));
    await waitFor(() => {
      const reorder = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/order' && c[1]?.method === 'PUT');
      expect(reorder).toBeTruthy();
      expect(JSON.parse(reorder![1].body as string)).toEqual({ fieldIds: [2, 1] });
    });
  });

  it('moves a field down', async () => {
    const a = makeField({ id: 1, name: 'a', label: 'A', position: 0 });
    const b = makeField({ id: 2, name: 'b', label: 'B', position: 1 });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [a, b] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(200, { id: 1, name: 'My Form', active: false, recordCount: 0, fields: [b, a], createdAt: 'x', updatedAt: 'x' }))
      .mockResolvedValue(jsonResponse(200, { id: 1, name: 'My Form', active: false, recordCount: 0, fields: [b, a], createdAt: 'x', updatedAt: 'x' }));

    renderEdit();
    fireEvent.click(await screen.findByLabelText(/move a down/i));
    await waitFor(() => {
      const reorder = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/order' && c[1]?.method === 'PUT');
      expect(reorder).toBeTruthy();
      expect(JSON.parse(reorder![1].body as string)).toEqual({ fieldIds: [2, 1] });
    });
  });

  it('disables move-up on first field and move-down on last field', async () => {
    const a = makeField({ id: 1, name: 'a', label: 'A', position: 0 });
    const b = makeField({ id: 2, name: 'b', label: 'B', position: 1 });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [a, b] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    expect(await screen.findByLabelText(/move a up/i)).toBeDisabled();
    expect(screen.getByLabelText(/move b down/i)).toBeDisabled();
  });

  it('adds an option to a select field', async () => {
    const field = makeField({ id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(201, { id: 11, name: 'Red', position: 0 }))
      .mockResolvedValue(formResponse({ fields: [{ ...field, options: [{ id: 11, name: 'Red', position: 0 }] }] }));

    renderEdit();
    const newOptionInput = await screen.findByPlaceholderText(/new option/i);
    fireEvent.change(newOptionInput, { target: { value: 'Red' } });
    fireEvent.click(screen.getByRole('button', { name: /^add option$/i }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9/options' && c[1]?.method === 'POST');
      expect(post).toBeTruthy();
      expect(JSON.parse(post![1].body as string)).toEqual({ name: 'Red' });
    });
  });

  it('adds an option by pressing Enter', async () => {
    const field = makeField({ id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(201, { id: 11, name: 'Blue', position: 0 }))
      .mockResolvedValue(formResponse({ fields: [{ ...field, options: [{ id: 11, name: 'Blue', position: 0 }] }] }));

    renderEdit();
    const newOptionInput = await screen.findByPlaceholderText(/new option/i);
    fireEvent.change(newOptionInput, { target: { value: 'Blue' } });
    fireEvent.keyDown(newOptionInput, { key: 'Enter', code: 'Enter' });
    await waitFor(() => {
      const post = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9/options' && c[1]?.method === 'POST');
      expect(post).toBeTruthy();
    });
  });

  it('does not POST a blank option when add is clicked', async () => {
    const field = makeField({ id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    await screen.findByPlaceholderText(/new option/i);
    expect(screen.getByRole('button', { name: /^add option$/i })).toBeDisabled();
  });

  it('does nothing when Enter is pressed with a blank option name', async () => {
    const field = makeField({ id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    const input = await screen.findByPlaceholderText(/new option/i);
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    expect(fetchMock.mock.calls.find((c) => (c[0] as string).includes('/options') && c[1]?.method === 'POST')).toBeUndefined();
  });

  it('does not submit when a non-Enter key is pressed in the option input', async () => {
    const field = makeField({ id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    const input = await screen.findByPlaceholderText(/new option/i);
    fireEvent.change(input, { target: { value: 'X' } });
    fireEvent.keyDown(input, { key: 'a', code: 'KeyA' });
    expect(fetchMock.mock.calls.find((c) => (c[0] as string).includes('/options') && c[1]?.method === 'POST')).toBeUndefined();
  });

  it('shows an error when saving a field fails', async () => {
    const field = makeField({ id: 9, label: 'X' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(409, { message: 'field save failed' }));
    renderEdit();
    await screen.findByText(/^edit form$/i);
    const labelInput = document.querySelector('#field-9-label') as HTMLInputElement;
    fireEvent.change(labelInput, { target: { value: 'Z' } });
    fireEvent.blur(labelInput);
    expect(await screen.findByText(/field save failed/i)).toBeInTheDocument();
  });

  it('disables the add-field button while the add-field mutation is pending', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockReturnValueOnce(new Promise(() => {}));
    renderEdit();
    await screen.findByText(/no fields yet/i);
    fireEvent.change(screen.getByLabelText(/^name$/i, { selector: '#add-field-name' }), { target: { value: 'a' } });
    fireEvent.change(screen.getByLabelText(/^label$/i, { selector: '#add-field-label' }), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /^add field$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^add field$/i })).toBeDisabled();
    });
  });

  it('still renders the add panel when no field types are available', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(jsonResponse(200, []));
    renderEdit();
    await screen.findByText(/no fields yet/i);
    const select = document.querySelector('#add-field-type') as HTMLSelectElement;
    expect(select).toBeInTheDocument();
    expect(select.querySelectorAll('option').length).toBe(0);
  });

  it('shows an error when adding an option fails', async () => {
    const field = makeField({ id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(500, { message: 'option failed' }));
    renderEdit();
    fireEvent.change(await screen.findByPlaceholderText(/new option/i), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: /^add option$/i }));
    expect(await screen.findByText(/option failed/i)).toBeInTheDocument();
  });

  it('renames an option on blur', async () => {
    const field = makeField({
      id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick',
      options: [{ id: 11, name: 'Old', position: 0 }],
    });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(200, { id: 11, name: 'New', position: 0 }))
      .mockResolvedValue(formResponse({ fields: [{ ...field, options: [{ id: 11, name: 'New', position: 0 }] }] }));

    renderEdit();
    const optionInputs = await screen.findAllByRole('textbox');
    const optionInput = optionInputs.find((el) => (el as HTMLInputElement).value === 'Old')!;
    fireEvent.change(optionInput, { target: { value: 'New' } });
    fireEvent.blur(optionInput);
    await waitFor(() => {
      const patch = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9/options/11' && c[1]?.method === 'PATCH');
      expect(patch).toBeTruthy();
      expect(JSON.parse(patch![1].body as string)).toEqual({ name: 'New' });
    });
  });

  it('reverts an option name when blurred blank', async () => {
    const field = makeField({
      id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick',
      options: [{ id: 11, name: 'Real', position: 0 }],
    });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    const optionInputs = await screen.findAllByRole('textbox');
    const optionInput = optionInputs.find((el) => (el as HTMLInputElement).value === 'Real')! as HTMLInputElement;
    fireEvent.change(optionInput, { target: { value: '' } });
    fireEvent.blur(optionInput);
    await waitFor(() => expect(optionInput.value).toBe('Real'));
    expect(fetchMock.mock.calls.find((c) => c[1]?.method === 'PATCH' && (c[0] as string).includes('/options/11'))).toBeUndefined();
  });

  it('does not save the option when blurred unchanged', async () => {
    const field = makeField({
      id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick',
      options: [{ id: 11, name: 'Same', position: 0 }],
    });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    const optionInputs = await screen.findAllByRole('textbox');
    const optionInput = optionInputs.find((el) => (el as HTMLInputElement).value === 'Same')!;
    fireEvent.blur(optionInput);
    expect(fetchMock.mock.calls.find((c) => c[1]?.method === 'PATCH' && (c[0] as string).includes('/options/11'))).toBeUndefined();
  });

  it('deletes an option', async () => {
    const field = makeField({
      id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick',
      options: [{ id: 11, name: 'A', position: 0 }],
    });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(noContentResponse())
      .mockResolvedValue(formResponse({ fields: [{ ...field, options: [] }] }));

    renderEdit();
    fireEvent.click(await screen.findByLabelText(/delete option a/i));
    await waitFor(() => {
      const del = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9/options/11' && c[1]?.method === 'DELETE');
      expect(del).toBeTruthy();
    });
  });

  it('moves an option up', async () => {
    const field = makeField({
      id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick',
      options: [
        { id: 11, name: 'A', position: 0 },
        { id: 12, name: 'B', position: 1 },
      ],
    });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(200, [
        { id: 12, name: 'B', position: 0 },
        { id: 11, name: 'A', position: 1 },
      ]))
      .mockResolvedValue(formResponse({
        fields: [{
          ...field,
          options: [
            { id: 12, name: 'B', position: 0 },
            { id: 11, name: 'A', position: 1 },
          ],
        }],
      }));

    renderEdit();
    fireEvent.click(await screen.findByLabelText(/move b up/i));
    await waitFor(() => {
      const reorder = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9/options/order' && c[1]?.method === 'PUT');
      expect(reorder).toBeTruthy();
      expect(JSON.parse(reorder![1].body as string)).toEqual({ optionIds: [12, 11] });
    });
  });

  it('moves an option down', async () => {
    const field = makeField({
      id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick',
      options: [
        { id: 11, name: 'A', position: 0 },
        { id: 12, name: 'B', position: 1 },
      ],
    });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(200, [
        { id: 12, name: 'B', position: 0 },
        { id: 11, name: 'A', position: 1 },
      ]))
      .mockResolvedValue(formResponse({
        fields: [{
          ...field,
          options: [
            { id: 12, name: 'B', position: 0 },
            { id: 11, name: 'A', position: 1 },
          ],
        }],
      }));

    renderEdit();
    fireEvent.click(await screen.findByLabelText(/move a down/i));
    await waitFor(() => {
      const reorder = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9/options/order' && c[1]?.method === 'PUT');
      expect(reorder).toBeTruthy();
      expect(JSON.parse(reorder![1].body as string)).toEqual({ optionIds: [12, 11] });
    });
  });

  it('renders an empty option list note for select with no options', async () => {
    const field = makeField({ id: 9, fieldTypeId: 2, fieldTypeName: 'select', label: 'Pick' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    expect(await screen.findByText(/no options yet/i)).toBeInTheDocument();
  });

  it('renders preview for various field types', async () => {
    const fields: RawField[] = [
      makeField({ id: 1, fieldTypeId: 1, fieldTypeName: 'text', name: 't', label: 'Text', help: 'help-text' }),
      makeField({ id: 2, fieldTypeId: 4, fieldTypeName: 'checkbox', name: 'c', label: 'Check' }),
      makeField({
        id: 3, fieldTypeId: 3, fieldTypeName: 'radio', name: 'r', label: 'Radio',
        options: [{ id: 30, name: 'OneRadio', position: 0 }],
      }),
      makeField({
        id: 4, fieldTypeId: 2, fieldTypeName: 'select', name: 's', label: 'Sel',
        options: [{ id: 40, name: 'OneOpt', position: 0 }],
      }),
      makeField({ id: 5, fieldTypeId: 5, fieldTypeName: 'textarea', name: 'ta', label: 'TA' }),
      makeField({ id: 6, fieldTypeId: 6, fieldTypeName: 'date', name: 'd', label: 'D' }),
    ];
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields }))
      .mockResolvedValueOnce(fieldTypesResponse());

    renderEdit();
    expect(await screen.findByText('OneRadio')).toBeInTheDocument();
    expect(screen.getByText('OneOpt')).toBeInTheDocument();
    expect(screen.getAllByText('help-text').length).toBeGreaterThanOrEqual(1);
  });

  it('shows "No options" in radio preview when there are no options', async () => {
    const field = makeField({ id: 3, fieldTypeId: 3, fieldTypeName: 'radio', name: 'r', label: 'Radio' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    expect(await screen.findByText('No options.')).toBeInTheDocument();
  });

  it('renders preview for a checkboxes field with options', async () => {
    const field = makeField({
      id: 7, fieldTypeId: 6, fieldTypeName: 'checkboxes', name: 'tops', label: 'Toppings',
      options: [{ id: 70, name: 'Cheese', position: 0 }, { id: 71, name: 'Pepperoni', position: 1 }],
    });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    expect(await screen.findByLabelText('Cheese')).toHaveAttribute('type', 'checkbox');
    expect(screen.getByLabelText('Pepperoni')).toHaveAttribute('type', 'checkbox');
  });

  it('shows "No options." in checkboxes preview when there are no options', async () => {
    const field = makeField({ id: 7, fieldTypeId: 6, fieldTypeName: 'checkboxes', name: 't', label: 'Toppings' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    expect(await screen.findByText('No options.')).toBeInTheDocument();
  });

  it('shows the option editor for a checkboxes field type', async () => {
    const field = makeField({ id: 9, fieldTypeId: 6, fieldTypeName: 'checkboxes', label: 'Toppings' });
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse())
      .mockResolvedValueOnce(jsonResponse(201, { id: 11, name: 'Cheese', position: 0 }))
      .mockResolvedValue(formResponse({ fields: [{ ...field, options: [{ id: 11, name: 'Cheese', position: 0 }] }] }));

    renderEdit();
    const newOptionInput = await screen.findByPlaceholderText(/new option/i);
    fireEvent.change(newOptionInput, { target: { value: 'Cheese' } });
    fireEvent.click(screen.getByRole('button', { name: /^add option$/i }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/forms/1/fields/9/options' && c[1]?.method === 'POST');
      expect(post).toBeTruthy();
      expect(JSON.parse(post![1].body as string)).toEqual({ name: 'Cheese' });
    });
  });

  it('falls back to "Untitled" preview when name is blank', async () => {
    const field = makeField({ id: 1 });
    fetchMock
      .mockResolvedValueOnce(formResponse({ name: '', fields: [field] }))
      .mockResolvedValueOnce(fieldTypesResponse());
    renderEdit();
    expect(await screen.findByText(/untitled/i)).toBeInTheDocument();
  });
});
