import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface FieldType {
  id: number;
  name: string;
}

export interface FormFieldOption {
  id: number;
  name: string;
  position: number;
}

export interface FormField {
  id: number;
  fieldTypeId: number;
  fieldTypeName: string;
  name: string;
  label: string;
  placeholder: string;
  help: string;
  position: number;
  options: FormFieldOption[];
}

export interface FormGroupRow {
  id: number;
  position: number;
  fields: FormField[];
}

export interface FormGroup {
  id: number;
  title: string;
  position: number;
  rows: FormGroupRow[];
}

export interface CrmForm {
  id: number;
  name: string;
  active: boolean;
  recordCount: number;
  groups: FormGroup[];
  createdAt: string;
  updatedAt: string;
}

export interface FieldInput {
  fieldTypeId: number;
  name: string;
  label: string;
  placeholder?: string;
  help?: string;
}

export interface FieldUpdateInput {
  fieldTypeId?: number;
  name?: string;
  label?: string;
  placeholder?: string;
  help?: string;
}

export interface FormCreateInput {
  name: string;
}

export interface FormUpdateInput {
  name?: string;
  active?: boolean;
}

interface RawFormField extends Omit<FormField, 'placeholder' | 'help' | 'options'> {
  placeholder: string | null;
  help: string | null;
  options: FormFieldOption[] | null;
}

interface RawFormGroupRow extends Omit<FormGroupRow, 'fields'> {
  fields: RawFormField[] | null;
}

interface RawFormGroup extends Omit<FormGroup, 'title' | 'rows'> {
  title: string | null;
  rows: RawFormGroupRow[] | null;
}

interface RawForm extends Omit<CrmForm, 'groups'> {
  groups: RawFormGroup[];
}

function normalizeField(f: RawFormField): FormField {
  return {
    ...f,
    placeholder: f.placeholder ?? '',
    help: f.help ?? '',
    options: f.options ?? [],
  };
}

function normalizeRow(r: RawFormGroupRow): FormGroupRow {
  return { ...r, fields: (r.fields ?? []).map(normalizeField) };
}

function normalizeGroup(g: RawFormGroup): FormGroup {
  return {
    ...g,
    title: g.title ?? '',
    rows: (g.rows ?? []).map(normalizeRow),
  };
}

function normalizeForm(f: RawForm): CrmForm {
  return { ...f, groups: f.groups.map(normalizeGroup) };
}

export async function listForms(page = 0, size = 20): Promise<PagedModel<CrmForm>> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  const raw = await api<PagedModel<RawForm>>(`/api/v1/forms?${params}`);
  return { ...raw, content: raw.content.map(normalizeForm) };
}

export async function getForm(id: number): Promise<CrmForm> {
  return normalizeForm(await api<RawForm>(`/api/v1/forms/${id}`));
}

export async function createForm(input: FormCreateInput): Promise<CrmForm> {
  return normalizeForm(await api<RawForm>('/api/v1/forms', { method: 'POST', body: JSON.stringify(input) }));
}

export async function updateForm(id: number, input: FormUpdateInput): Promise<CrmForm> {
  return normalizeForm(await api<RawForm>(`/api/v1/forms/${id}`, {
    method: 'PATCH', body: JSON.stringify(input),
  }));
}

export function deleteForm(id: number): Promise<void> {
  return api(`/api/v1/forms/${id}`, { method: 'DELETE' });
}

export async function addGroup(formId: number, title?: string): Promise<FormGroup> {
  const raw = await api<RawFormGroup>(`/api/v1/forms/${formId}/groups`, {
    method: 'POST',
    body: JSON.stringify({ title: title ?? null }),
  });
  return normalizeGroup(raw);
}

export async function updateGroup(formId: number, groupId: number, title: string): Promise<FormGroup> {
  const raw = await api<RawFormGroup>(`/api/v1/forms/${formId}/groups/${groupId}`, {
    method: 'PATCH', body: JSON.stringify({ title }),
  });
  return normalizeGroup(raw);
}

export function deleteGroup(formId: number, groupId: number): Promise<void> {
  return api(`/api/v1/forms/${formId}/groups/${groupId}`, { method: 'DELETE' });
}

export async function reorderGroups(formId: number, groupIds: number[]): Promise<CrmForm> {
  return normalizeForm(await api<RawForm>(`/api/v1/forms/${formId}/groups/order`, {
    method: 'PUT', body: JSON.stringify({ groupIds }),
  }));
}

export async function addRow(formId: number, groupId: number): Promise<FormGroupRow> {
  const raw = await api<RawFormGroupRow>(`/api/v1/forms/${formId}/groups/${groupId}/rows`, {
    method: 'POST',
  });
  return normalizeRow(raw);
}

export function deleteRow(formId: number, groupId: number, rowId: number): Promise<void> {
  return api(`/api/v1/forms/${formId}/groups/${groupId}/rows/${rowId}`, { method: 'DELETE' });
}

export async function reorderRows(formId: number, groupId: number, rowIds: number[]): Promise<FormGroup> {
  const raw = await api<RawFormGroup>(`/api/v1/forms/${formId}/groups/${groupId}/rows/order`, {
    method: 'PUT', body: JSON.stringify({ rowIds }),
  });
  return normalizeGroup(raw);
}

export async function addField(formId: number, rowId: number, input: FieldInput): Promise<FormField> {
  const raw = await api<RawFormField>(`/api/v1/forms/${formId}/rows/${rowId}/fields`, {
    method: 'POST',
    body: JSON.stringify({
      fieldTypeId: input.fieldTypeId,
      name: input.name,
      label: input.label,
      placeholder: input.placeholder ?? '',
      help: input.help ?? '',
    }),
  });
  return normalizeField(raw);
}

export async function updateField(
  formId: number, fieldId: number, input: FieldUpdateInput,
): Promise<FormField> {
  const raw = await api<RawFormField>(`/api/v1/forms/${formId}/fields/${fieldId}`, {
    method: 'PATCH', body: JSON.stringify(input),
  });
  return normalizeField(raw);
}

export function deleteField(formId: number, fieldId: number): Promise<void> {
  return api(`/api/v1/forms/${formId}/fields/${fieldId}`, { method: 'DELETE' });
}

export async function reorderFields(formId: number, rowId: number, fieldIds: number[]): Promise<FormGroupRow> {
  const raw = await api<RawFormGroupRow>(`/api/v1/forms/${formId}/rows/${rowId}/fields/order`, {
    method: 'PUT', body: JSON.stringify({ fieldIds }),
  });
  return normalizeRow(raw);
}

export function addFieldOption(
  formId: number, fieldId: number, name: string,
): Promise<FormFieldOption> {
  return api<FormFieldOption>(`/api/v1/forms/${formId}/fields/${fieldId}/options`, {
    method: 'POST', body: JSON.stringify({ name }),
  });
}

export function updateFieldOption(
  formId: number, fieldId: number, optionId: number, name: string,
): Promise<FormFieldOption> {
  return api<FormFieldOption>(`/api/v1/forms/${formId}/fields/${fieldId}/options/${optionId}`, {
    method: 'PATCH', body: JSON.stringify({ name }),
  });
}

export function deleteFieldOption(
  formId: number, fieldId: number, optionId: number,
): Promise<void> {
  return api(`/api/v1/forms/${formId}/fields/${fieldId}/options/${optionId}`, { method: 'DELETE' });
}

export function reorderFieldOptions(
  formId: number, fieldId: number, optionIds: number[],
): Promise<FormFieldOption[]> {
  return api<FormFieldOption[]>(`/api/v1/forms/${formId}/fields/${fieldId}/options/order`, {
    method: 'PUT', body: JSON.stringify({ optionIds }),
  });
}

export function listFieldTypes(): Promise<FieldType[]> {
  return api<FieldType[]>('/api/v1/field-types');
}

export interface FormRecordValueInput {
  formFieldId: number;
  value: string;
}

export interface FormRecordValue {
  id: number;
  formFieldId: number;
  fieldName: string;
  fieldLabel: string;
  position: number;
  value: string;
}

export interface FormRecord {
  id: number;
  formId: number;
  userId: number;
  values: FormRecordValue[];
  createdAt: string;
  updatedAt: string;
}

interface RawFormRecordValue extends Omit<FormRecordValue, 'value' | 'fieldName' | 'fieldLabel'> {
  fieldName: string | null;
  fieldLabel: string | null;
  value: string | null;
}

interface RawFormRecord extends Omit<FormRecord, 'values'> {
  values: RawFormRecordValue[];
}

function normalizeRecord(r: RawFormRecord): FormRecord {
  return {
    ...r,
    values: r.values.map((v) => ({
      ...v,
      fieldName: v.fieldName ?? '',
      fieldLabel: v.fieldLabel ?? '',
      value: v.value ?? '',
    })),
  };
}

export async function submitForm(formId: number, values: FormRecordValueInput[]): Promise<FormRecord> {
  return normalizeRecord(await api<RawFormRecord>(
    `/api/v1/forms/${formId}/records`,
    { method: 'POST', body: JSON.stringify({ values }) },
  ));
}

export async function listFormRecords(formId: number, page = 0, size = 20): Promise<PagedModel<FormRecord>> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  const raw = await api<PagedModel<RawFormRecord>>(`/api/v1/forms/${formId}/records?${params}`);
  return { ...raw, content: raw.content.map(normalizeRecord) };
}

export async function getFormRecord(formId: number, recordId: number): Promise<FormRecord> {
  return normalizeRecord(await api<RawFormRecord>(`/api/v1/forms/${formId}/records/${recordId}`));
}

export function flattenFields(form: CrmForm): FormField[] {
  const out: FormField[] = [];
  for (const g of form.groups) for (const r of g.rows) for (const f of r.fields) out.push(f);
  return out;
}
