import { api } from '../../api/client';
import type { PagedModel } from '../../api/client';

export interface Tenant {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface TenantInput {
  name: string;
}

export type SortDir = 'asc' | 'desc';

export async function listTenants(
  q: string,
  page = 0,
  size = 20,
  sort: SortDir = 'asc',
): Promise<PagedModel<Tenant>> {
  const params = new URLSearchParams({ page: String(page), size: String(size), sort: `name,${sort}` });
  if (q.trim()) params.set('q', q.trim());
  return api<PagedModel<Tenant>>(`/api/v1/tenants?${params}`);
}

export function createTenant(input: TenantInput): Promise<Tenant> {
  return api<Tenant>('/api/v1/tenants', { method: 'POST', body: JSON.stringify(input) });
}

export function updateTenant(id: number, input: TenantInput): Promise<Tenant> {
  return api<Tenant>(`/api/v1/tenants/${id}`, { method: 'PUT', body: JSON.stringify(input) });
}

export function deleteTenant(id: number): Promise<void> {
  return api(`/api/v1/tenants/${id}`, { method: 'DELETE' });
}
