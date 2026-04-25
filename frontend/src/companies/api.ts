import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface Company {
  id: number;
  name: string;
  domain: string | null;
  industry: string | null;
  size: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyInput {
  name: string;
  domain?: string;
  industry?: string;
  size?: string;
  notes?: string;
}

export function listCompanies(q: string, page = 0, size = 20): Promise<PagedModel<Company>> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (q.trim()) params.set('q', q.trim());
  return api(`/api/v1/companies?${params}`);
}

export function getCompany(id: number): Promise<Company> {
  return api(`/api/v1/companies/${id}`);
}

export function createCompany(input: CompanyInput): Promise<Company> {
  return api('/api/v1/companies', { method: 'POST', body: JSON.stringify(input) });
}

export function updateCompany(id: number, input: CompanyInput): Promise<Company> {
  return api(`/api/v1/companies/${id}`, { method: 'PUT', body: JSON.stringify(input) });
}

export function deleteCompany(id: number): Promise<void> {
  return api(`/api/v1/companies/${id}`, { method: 'DELETE' });
}
