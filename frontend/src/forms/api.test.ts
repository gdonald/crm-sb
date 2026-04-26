import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createForm, deleteForm, getForm, getFormRecord, listFieldTypes, listForms, listFormRecords, submitForm } from './api';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function noContent(): Response { return new Response(null, { status: 204 }); }

describe('forms API client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/forms', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('listForms passes default page and size', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 },
    }));
    await listForms();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms?page=0&size=20');
  });

  it('listForms normalizes nullable field strings on returned forms', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [{
        id: 1, uuid: 'u', name: 'F', active: true,
        fields: [{
          id: 9, uuid: 'fu', fieldTypeId: 1, fieldTypeName: 'text',
          name: 'msg', label: 'Msg', placeholder: null, help: null, position: 0,
        }],
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }],
      page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
    }));
    const page = await listForms(2, 5);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms?page=2&size=5');
    expect(page.content[0].fields[0].placeholder).toBe('');
    expect(page.content[0].fields[0].help).toBe('');
  });

  it('getForm fetches by id and normalizes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 7, uuid: 'u', name: 'F', active: true,
      fields: [{
        id: 9, uuid: 'fu', fieldTypeId: 1, fieldTypeName: 'text',
        name: 'msg', label: 'Msg', placeholder: 'p', help: 'h', position: 0,
      }],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    const f = await getForm(7);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/7');
    expect(f.fields[0].placeholder).toBe('p');
    expect(f.fields[0].help).toBe('h');
  });

  it('createForm POSTs the input body', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 1, uuid: 'u', name: 'New', active: true, fields: [],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    await createForm({ name: 'New', fields: [{ fieldTypeId: 1, name: 'a', label: 'A' }] });
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.name).toBe('New');
    expect(body.fields[0].fieldTypeId).toBe(1);
  });

  it('deleteForm DELETEs and resolves on 204', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await expect(deleteForm(1)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('submitForm POSTs values to the form records endpoint and normalizes nulls', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 1, formId: 5, userId: 7,
      values: [{ id: 10, formFieldId: 9, value: null }],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    const r = await submitForm(5, [{ formFieldId: 9, value: '' }]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/5/records');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      values: [{ formFieldId: 9, value: '' }],
    });
    expect(r.values[0].value).toBe('');
  });

  it('listFormRecords passes pagination and normalizes nullable values', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [{
        id: 100, formId: 5, userId: 7, values: [],
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      }],
      page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
    }));
    const page = await listFormRecords(5, 1, 10);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/5/records?page=1&size=10');
    expect(page.content[0].id).toBe(100);
  });

  it('getFormRecord fetches detail and normalizes value/label/name nulls', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 100, formId: 5, userId: 7,
      values: [{
        id: 1, formFieldId: 9, fieldName: null, fieldLabel: null, position: 0, value: null,
      }],
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    }));
    const r = await getFormRecord(5, 100);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/5/records/100');
    expect(r.values[0]).toMatchObject({
      fieldName: '', fieldLabel: '', value: '',
    });
  });

  it('listFieldTypes returns the array', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, [{ id: 1, name: 'text' }]));
    const types = await listFieldTypes();
    expect(types).toEqual([{ id: 1, name: 'text' }]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/field-types');
  });
});
