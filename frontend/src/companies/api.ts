import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface Company {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  contactCount: number;
}

export interface CompanyInput {
  name: string;
}

export type SortDir = 'asc' | 'desc';
export type SortColumn = 'name';

export async function listCompanies(
  q: string,
  page = 0,
  size = 20,
  sortColumn: SortColumn = 'name',
  sortDir: SortDir = 'asc',
): Promise<PagedModel<Company>> {
  const params = new URLSearchParams({ page: String(page), size: String(size), sort: `${sortColumn},${sortDir}` });
  if (q.trim()) params.set('q', q.trim());
  return api<PagedModel<Company>>(`/api/v1/companies?${params}`);
}

export function getCompany(id: number): Promise<Company> {
  return api<Company>(`/api/v1/companies/${id}`);
}

export function createCompany(input: CompanyInput): Promise<Company> {
  return api<Company>('/api/v1/companies', { method: 'POST', body: JSON.stringify(input) });
}

export function updateCompany(id: number, input: CompanyInput): Promise<Company> {
  return api<Company>(`/api/v1/companies/${id}`, { method: 'PUT', body: JSON.stringify(input) });
}

export function deleteCompany(id: number): Promise<void> {
  return api(`/api/v1/companies/${id}`, { method: 'DELETE' });
}
