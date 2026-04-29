import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addField, addFieldOption, addGroup, addRow,
  createForm, deleteField, deleteFieldOption, deleteForm, deleteGroup, deleteRow,
  flattenFields, getForm, getFormRecord, listFieldTypes, listForms, listFormRecords,
  reorderFieldOptions, reorderFields, reorderGroups, reorderRows,
  submitForm, updateField, updateFieldOption, updateForm, updateGroup,
} from '../../src/forms/api';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function noContent(): Response { return new Response(null, { status: 204 }); }

function makeRawForm(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 1,
    name: 'F',
    active: false,
    recordCount: 0,
    groups: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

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

  it('listForms normalizes nullable rows/fields/options', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [makeRawForm({
        groups: [{
          id: 100, title: null, position: 0,
          rows: [{
            id: 200, position: 0,
            fields: [{
              id: 9, fieldTypeId: 1, fieldTypeName: 'text',
              name: 'msg', label: 'Msg', placeholder: null, help: null, position: 0,
              options: null,
            }],
          }],
        }],
      })],
      page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
    }));
    const page = await listForms(2, 5);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms?page=2&size=5');
    const f = page.content[0];
    expect(f.groups[0].title).toBe('');
    expect(f.groups[0].rows[0].fields[0].placeholder).toBe('');
    expect(f.groups[0].rows[0].fields[0].help).toBe('');
    expect(f.groups[0].rows[0].fields[0].options).toEqual([]);
  });

  it('listForms tolerates null rows and fields arrays', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      content: [makeRawForm({
        groups: [
          { id: 1, title: 'A', position: 0, rows: null },
          {
            id: 2, title: null, position: 1,
            rows: [{ id: 3, position: 0, fields: null }],
          },
        ],
      })],
      page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
    }));
    const page = await listForms();
    expect(page.content[0].groups[0].rows).toEqual([]);
    expect(page.content[0].groups[1].rows[0].fields).toEqual([]);
  });

  it('getForm fetches by id and hydrates the hierarchy', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, makeRawForm({
      id: 7, name: 'F', active: true,
      groups: [{
        id: 10, title: 'Main', position: 0,
        rows: [{
          id: 20, position: 0,
          fields: [{
            id: 9, fieldTypeId: 1, fieldTypeName: 'select',
            name: 'pick', label: 'Pick', placeholder: 'p', help: 'h', position: 0,
            options: [{ id: 1, name: 'A', position: 0 }],
          }],
        }],
      }],
    })));
    const f = await getForm(7);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/7');
    expect(f.groups[0].title).toBe('Main');
    expect(f.groups[0].rows[0].fields[0].placeholder).toBe('p');
    expect(f.groups[0].rows[0].fields[0].options).toEqual([{ id: 1, name: 'A', position: 0 }]);
  });

  it('flattenFields walks groups → rows → fields', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, makeRawForm({
      groups: [
        {
          id: 1, title: null, position: 0,
          rows: [
            {
              id: 11, position: 0,
              fields: [
                { id: 100, fieldTypeId: 1, fieldTypeName: 'text', name: 'a', label: 'A', placeholder: null, help: null, position: 0, options: [] },
                { id: 101, fieldTypeId: 1, fieldTypeName: 'text', name: 'b', label: 'B', placeholder: null, help: null, position: 1, options: [] },
              ],
            },
            {
              id: 12, position: 1,
              fields: [
                { id: 102, fieldTypeId: 1, fieldTypeName: 'text', name: 'c', label: 'C', placeholder: null, help: null, position: 0, options: [] },
              ],
            },
          ],
        },
      ],
    })));
    const f = await getForm(1);
    expect(flattenFields(f).map((ff) => ff.id)).toEqual([100, 101, 102]);
  });

  it('createForm POSTs just the name', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, makeRawForm({ id: 1, name: 'New' })));
    await createForm({ name: 'New' });
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ name: 'New' });
  });

  it('updateForm PATCHes the body', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, makeRawForm({ id: 1, name: 'X', active: true })));
    await updateForm(1, { name: 'X', active: true });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1');
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ name: 'X', active: true });
  });

  it('deleteForm DELETEs and resolves on 204', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await expect(deleteForm(1)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('addGroup POSTs and normalizes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 5, title: null, position: 0, rows: null,
    }));
    const g = await addGroup(1, 'My Group');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/groups');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ title: 'My Group' });
    expect(g.title).toBe('');
    expect(g.rows).toEqual([]);
  });

  it('addGroup with no title sends null', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 5, title: null, position: 0, rows: [],
    }));
    await addGroup(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ title: null });
  });

  it('updateGroup PATCHes the title', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 5, title: 'Renamed', position: 0, rows: [],
    }));
    await updateGroup(1, 5, 'Renamed');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/groups/5');
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ title: 'Renamed' });
  });

  it('deleteGroup DELETEs', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await deleteGroup(1, 5);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/groups/5');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('reorderGroups PUTs', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, makeRawForm()));
    await reorderGroups(1, [3, 2, 1]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/groups/order');
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ groupIds: [3, 2, 1] });
  });

  it('addRow POSTs and normalizes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { id: 11, position: 0, fields: null }));
    const r = await addRow(1, 5);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/groups/5/rows');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(r.fields).toEqual([]);
  });

  it('deleteRow DELETEs', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await deleteRow(1, 5, 11);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/groups/5/rows/11');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('reorderRows PUTs', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 5, title: null, position: 0, rows: [],
    }));
    await reorderRows(1, 5, [12, 11]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/groups/5/rows/order');
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ rowIds: [12, 11] });
  });

  it('addField POSTs to the row and normalizes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 9, fieldTypeId: 1, fieldTypeName: 'text',
      name: 'a', label: 'A', placeholder: null, help: null, position: 0, options: null,
    }));
    const field = await addField(1, 11, { fieldTypeId: 1, name: 'a', label: 'A' });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/rows/11/fields');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toEqual({ fieldTypeId: 1, name: 'a', label: 'A', placeholder: '', help: '' });
    expect(field.placeholder).toBe('');
    expect(field.options).toEqual([]);
  });

  it('addField passes through provided placeholder and help', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 9, fieldTypeId: 1, fieldTypeName: 'text',
      name: 'a', label: 'A', placeholder: 'p', help: 'h', position: 0, options: [],
    }));
    await addField(1, 11, { fieldTypeId: 1, name: 'a', label: 'A', placeholder: 'p', help: 'h' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      fieldTypeId: 1, name: 'a', label: 'A', placeholder: 'p', help: 'h',
    });
  });

  it('updateField PATCHes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      id: 9, fieldTypeId: 1, fieldTypeName: 'text',
      name: 'a', label: 'B', placeholder: null, help: null, position: 0, options: [],
    }));
    await updateField(1, 9, { label: 'B' });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/fields/9');
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ label: 'B' });
  });

  it('deleteField DELETEs', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await deleteField(1, 9);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/fields/9');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('reorderFields PUTs to the row', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 11, position: 0, fields: [] }));
    await reorderFields(1, 11, [9, 8, 7]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/rows/11/fields/order');
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ fieldIds: [9, 8, 7] });
  });

  it('addFieldOption POSTs the name', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { id: 1, name: 'A', position: 0 }));
    await addFieldOption(1, 9, 'A');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/fields/9/options');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ name: 'A' });
  });

  it('updateFieldOption PATCHes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 1, name: 'B', position: 0 }));
    await updateFieldOption(1, 9, 1, 'B');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/fields/9/options/1');
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
  });

  it('deleteFieldOption DELETEs', async () => {
    fetchMock.mockResolvedValueOnce(noContent());
    await deleteFieldOption(1, 9, 1);
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('reorderFieldOptions PUTs', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, []));
    await reorderFieldOptions(1, 9, [3, 2, 1]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/forms/1/fields/9/options/order');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({ optionIds: [3, 2, 1] });
  });

  it('submitForm POSTs values and normalizes nulls', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, {
      id: 1, formId: 5, userId: 7,
      values: [{ id: 10, formFieldId: 9, value: null, fieldName: null, fieldLabel: null, position: 0 }],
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
