import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormRecordDetailPage from '../../src/forms/FormRecordDetailPage';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const formResponse = (overrides: { fields?: unknown[] } = {}) => {
  const fields = overrides.fields ?? [];
  return jsonResponse(200, {
    id: 1, name: 'Contact Us', active: true, recordCount: 1,
    groups: fields.length === 0 ? [] : [{
      id: 100, title: null, position: 0,
      rows: [{ id: 200, position: 0, fields }],
    }],
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  });
};

const recordResponse = (overrides: { values?: unknown[] } = {}) => jsonResponse(200, {
  id: 100, formId: 1, userId: 7,
  values: overrides.values ?? [{
    id: 50, formFieldId: 9, fieldName: 'msg', fieldLabel: 'Message',
    position: 0, value: 'Howdy!',
  }],
  createdAt: '2026-04-25T20:00:00Z',
  updatedAt: '2026-04-25T20:00:00Z',
});

describe('FormRecordDetailPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms/1/records/100', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the form name, record metadata, and field responses', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(recordResponse());
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByRole('heading', { name: /Contact Us — submission #100/i })).toBeInTheDocument();
    expect(screen.getByText('Message')).toBeInTheDocument();
    expect(screen.getByText('msg')).toBeInTheDocument();
    expect(screen.getByText('Howdy!')).toBeInTheDocument();
  });

  it('shows the empty-state when there are no values', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(recordResponse({ values: [] }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText(/no field responses recorded/i)).toBeInTheDocument();
  });

  it('renders an em-dash for an empty value', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'msg', fieldLabel: 'Message',
          position: 0, value: '',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('—')).toBeInTheDocument();
  });

  it('surfaces the form load error', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(404, { message: 'form not found' }))
      .mockResolvedValueOnce(recordResponse());
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText(/form not found/i)).toBeInTheDocument();
  });

  it('surfaces the record load error', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse())
      .mockResolvedValueOnce(jsonResponse(404, { message: 'form record not found' }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText(/form record not found/i)).toBeInTheDocument();
  });

  it('renders a color swatch alongside the hex code for valid color values', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 7, fieldTypeName: 'color',
          name: 'theme', label: 'Theme', placeholder: null, help: null, position: 0,
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'theme', fieldLabel: 'Theme',
          position: 0, value: '#ff8800',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('#ff8800')).toBeInTheDocument();
    const swatch = screen.getByLabelText('Color swatch #ff8800');
    expect(swatch).toBeInTheDocument();
    expect(swatch).toHaveStyle({ backgroundColor: '#ff8800' });
  });

  it('does not render a swatch when the color value is malformed', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 7, fieldTypeName: 'color',
          name: 'theme', label: 'Theme', placeholder: null, help: null, position: 0,
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'theme', fieldLabel: 'Theme',
          position: 0, value: 'not-a-color',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('not-a-color')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Color swatch/i)).not.toBeInTheDocument();
  });

  it('does not render a swatch for non-color fields with hex-like values', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 1, fieldTypeName: 'text',
          name: 'note', label: 'Note', placeholder: null, help: null, position: 0,
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'note', fieldLabel: 'Note',
          position: 0, value: '#ff8800',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('#ff8800')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Color swatch/i)).not.toBeInTheDocument();
  });

  it('shows a spinner while loading', () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    const { container } = renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(container.querySelector('.spinner-border')).toBeInTheDocument();
  });

  it('renders the option name for a select field value', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 2, fieldTypeName: 'select',
          name: 'fav', label: 'Favorite', placeholder: null, help: null, position: 0,
          options: [
            { id: 401, name: 'Red', position: 0 },
            { id: 402, name: 'Blue', position: 1 },
          ],
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'fav', fieldLabel: 'Favorite',
          position: 0, value: '402',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('Blue')).toBeInTheDocument();
    expect(screen.queryByText('402')).not.toBeInTheDocument();
  });

  it('falls back to raw value when select option no longer exists', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 2, fieldTypeName: 'select',
          name: 'fav', label: 'Favorite', placeholder: null, help: null, position: 0,
          options: [{ id: 401, name: 'Red', position: 0 }],
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'fav', fieldLabel: 'Favorite',
          position: 0, value: '999',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('999')).toBeInTheDocument();
  });

  it('renders an em-dash for an empty select value', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 2, fieldTypeName: 'select',
          name: 'fav', label: 'Favorite', placeholder: null, help: null, position: 0,
          options: [{ id: 401, name: 'Red', position: 0 }],
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'fav', fieldLabel: 'Favorite',
          position: 0, value: '',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('—')).toBeInTheDocument();
  });

  it('renders the option name for a radio field value', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 3, fieldTypeName: 'radio',
          name: 'pick', label: 'Pick', placeholder: null, help: null, position: 0,
          options: [{ id: 501, name: 'Yes', position: 0 }],
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'pick', fieldLabel: 'Pick',
          position: 0, value: '501',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('Yes')).toBeInTheDocument();
  });

  it('renders comma-separated names for checkboxes value', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 6, fieldTypeName: 'checkboxes',
          name: 'tops', label: 'Toppings', placeholder: null, help: null, position: 0,
          options: [
            { id: 601, name: 'Cheese', position: 0 },
            { id: 602, name: 'Pepperoni', position: 1 },
            { id: 603, name: 'Mushroom', position: 2 },
          ],
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'tops', fieldLabel: 'Toppings',
          position: 0, value: '{"601":1,"602":0,"603":1}',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('Cheese, Mushroom')).toBeInTheDocument();
  });

  it('renders em-dash when no checkboxes are checked', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 6, fieldTypeName: 'checkboxes',
          name: 'tops', label: 'Toppings', placeholder: null, help: null, position: 0,
          options: [{ id: 601, name: 'Cheese', position: 0 }],
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'tops', fieldLabel: 'Toppings',
          position: 0, value: '{"601":0}',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('—')).toBeInTheDocument();
  });

  it('renders em-dash when checkboxes value is an empty string', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 6, fieldTypeName: 'checkboxes',
          name: 'tops', label: 'Toppings', placeholder: null, help: null, position: 0,
          options: [{ id: 601, name: 'Cheese', position: 0 }],
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'tops', fieldLabel: 'Toppings',
          position: 0, value: '',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('—')).toBeInTheDocument();
  });

  it('falls back to raw value when checkboxes JSON is malformed', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 6, fieldTypeName: 'checkboxes',
          name: 'tops', label: 'Toppings', placeholder: null, help: null, position: 0,
          options: [{ id: 601, name: 'Cheese', position: 0 }],
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'tops', fieldLabel: 'Toppings',
          position: 0, value: '{not json',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('{not json')).toBeInTheDocument();
  });

  it('renders the textarea value as plain text', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({
        fields: [{
          id: 9, fieldTypeId: 5, fieldTypeName: 'textarea',
          name: 'bio', label: 'Bio', placeholder: null, help: null, position: 0,
        }],
      }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 9, fieldName: 'bio', fieldLabel: 'Bio',
          position: 0, value: 'multi\nline',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText(/multi\s+line/)).toBeInTheDocument();
  });

  it('falls back to raw value when the field is missing from the form', async () => {
    fetchMock
      .mockResolvedValueOnce(formResponse({ fields: [] }))
      .mockResolvedValueOnce(recordResponse({
        values: [{
          id: 50, formFieldId: 999, fieldName: 'orphan', fieldLabel: 'Orphan',
          position: 0, value: 'data',
        }],
      }));
    renderWithProviders(
      <Routes><Route path="/forms/:id/records/:recordId" element={<FormRecordDetailPage />} /></Routes>,
      '/forms/1/records/100',
    );
    expect(await screen.findByText('data')).toBeInTheDocument();
  });
});
