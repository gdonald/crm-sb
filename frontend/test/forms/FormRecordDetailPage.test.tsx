import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import FormRecordDetailPage from '../../src/forms/FormRecordDetailPage';
import { jsonResponse, renderWithProviders } from '../test-utils';

const fetchMock = vi.fn();

const formResponse = (overrides: { fields?: unknown[] } = {}) => jsonResponse(200, {
  id: 1, name: 'Contact Us', active: true, recordCount: 1,
  fields: overrides.fields ?? [],
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
});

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
});
