import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface FieldType {
  id: number;
  name: string;
}

export interface FormField {
  id: number;
  uuid: string;
  fieldTypeId: number;
  fieldTypeName: string;
  name: string;
  label: string;
  placeholder: string;
  help: string;
  position: number;
}

export interface CrmForm {
  id: number;
  uuid: string;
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

export interface FormInput {
  name: string;
  fields: FieldInput[];
}

interface RawFormField extends Omit<FormField, 'placeholder' | 'help'> {
  placeholder: string | null;
  help: string | null;
}

interface RawForm extends Omit<CrmForm, 'fields'> {
  fields: RawFormField[];
}

function normalizeField(f: RawFormField): FormField {
  return { ...f, placeholder: f.placeholder ?? '', help: f.help ?? '' };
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

export async function createForm(input: FormInput): Promise<CrmForm> {
  return normalizeForm(await api<RawForm>('/api/v1/forms', { method: 'POST', body: JSON.stringify(input) }));
}

export function deleteForm(id: number): Promise<void> {
  return api(`/api/v1/forms/${id}`, { method: 'DELETE' });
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
