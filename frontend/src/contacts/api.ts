import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface Contact {
  id: number;
  companyId: number;
  firstName: string;
  lastName: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

interface RawContact extends Omit<Contact, 'lastName' | 'email'> {
  lastName: string | null;
  email: string | null;
}

function normalize(c: RawContact): Contact {
  return {
    ...c,
    lastName: c.lastName ?? '',
    email: c.email ?? '',
  };
}

export interface ContactCreateInput {
  firstName: string;
  lastName?: string;
  email?: string;
}

export interface ContactUpdateInput extends ContactCreateInput {
  companyId: number;
}

export type SortDir = 'asc' | 'desc';
export type SortColumn = 'firstName' | 'email' | 'company.name';

async function pagedNormalize(promise: Promise<PagedModel<RawContact>>): Promise<PagedModel<Contact>> {
  const raw = await promise;
  return { ...raw, content: raw.content.map(normalize) };
}

export function listContacts(params: {
  q?: string;
  companyId?: number;
  page?: number;
  size?: number;
  sortColumn?: SortColumn;
  sortDir?: SortDir;
}): Promise<PagedModel<Contact>> {
  const sp = new URLSearchParams({
    page: String(params.page ?? 0),
    size: String(params.size ?? 20),
    sort: `${params.sortColumn ?? 'firstName'},${params.sortDir ?? 'asc'}`,
  });
  if (params.q?.trim()) sp.set('q', params.q.trim());
  if (params.companyId) sp.set('companyId', String(params.companyId));
  return pagedNormalize(api<PagedModel<RawContact>>(`/api/v1/contacts?${sp}`));
}

export function listContactsForCompany(companyId: number, page = 0, size = 50): Promise<PagedModel<Contact>> {
  const sp = new URLSearchParams({ page: String(page), size: String(size) });
  return pagedNormalize(api<PagedModel<RawContact>>(`/api/v1/companies/${companyId}/contacts?${sp}`));
}

export async function getContact(id: number): Promise<Contact> {
  return normalize(await api<RawContact>(`/api/v1/contacts/${id}`));
}

export async function createContact(companyId: number, input: ContactCreateInput): Promise<Contact> {
  return normalize(await api<RawContact>(`/api/v1/companies/${companyId}/contacts`, {
    method: 'POST',
    body: JSON.stringify(input),
  }));
}

export async function updateContact(id: number, input: ContactUpdateInput): Promise<Contact> {
  return normalize(await api<RawContact>(`/api/v1/contacts/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  }));
}

export function deleteContact(id: number): Promise<void> {
  return api(`/api/v1/contacts/${id}`, { method: 'DELETE' });
}
