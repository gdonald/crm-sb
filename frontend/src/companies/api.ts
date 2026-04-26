import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface Company {
  id: number;
  name: string;
  domain: string;
  industry: string;
  size: string;
  notes: string;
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

interface RawCompany extends Omit<Company, 'domain' | 'industry' | 'size' | 'notes'> {
  domain: string | null;
  industry: string | null;
  size: string | null;
  notes: string | null;
}

function normalize(c: RawCompany): Company {
  return {
    ...c,
    domain: c.domain ?? '',
    industry: c.industry ?? '',
    size: c.size ?? '',
    notes: c.notes ?? '',
  };
}

export async function listCompanies(q: string, page = 0, size = 20): Promise<PagedModel<Company>> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (q.trim()) params.set('q', q.trim());
  const raw = await api<PagedModel<RawCompany>>(`/api/v1/companies?${params}`);
  return { ...raw, content: raw.content.map(normalize) };
}

export async function getCompany(id: number): Promise<Company> {
  return normalize(await api<RawCompany>(`/api/v1/companies/${id}`));
}

export async function createCompany(input: CompanyInput): Promise<Company> {
  return normalize(await api<RawCompany>('/api/v1/companies', { method: 'POST', body: JSON.stringify(input) }));
}

export async function updateCompany(id: number, input: CompanyInput): Promise<Company> {
  return normalize(await api<RawCompany>(`/api/v1/companies/${id}`, { method: 'PUT', body: JSON.stringify(input) }));
}

export function deleteCompany(id: number): Promise<void> {
  return api(`/api/v1/companies/${id}`, { method: 'DELETE' });
}
