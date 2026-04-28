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

export interface CrmForm {
  id: number;
  name: string;
  active: boolean;
  recordCount: number;
  fields: FormField[];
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

interface RawForm extends Omit<CrmForm, 'fields'> {
  fields: RawFormField[];
}

function normalizeField(f: RawFormField): FormField {
  return {
    ...f,
    placeholder: f.placeholder ?? '',
    help: f.help ?? '',
    options: f.options ?? [],
  };
}

function normalizeForm(f: RawForm): CrmForm {
  return { ...f, fields: f.fields.map(normalizeField) };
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

export async function addField(formId: number, input: FieldInput): Promise<FormField> {
  const raw = await api<RawFormField>(`/api/v1/forms/${formId}/fields`, {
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

export async function reorderFields(formId: number, fieldIds: number[]): Promise<CrmForm> {
  return normalizeForm(await api<RawForm>(`/api/v1/forms/${formId}/fields/order`, {
    method: 'PUT', body: JSON.stringify({ fieldIds }),
  }));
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
