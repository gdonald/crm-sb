import { api } from '../../api/client';
import type { PagedModel } from '../../api/client';

export interface Tenant {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  userCount: number;
  contactCount: number;
  companyCount: number;
}

export interface TenantInput {
  name: string;
}

export type SortDir = 'asc' | 'desc';
export type SortColumn = 'name' | 'userCount' | 'contactCount' | 'companyCount';

export async function listTenants(
  q: string,
  page = 0,
  size = 20,
  sortColumn: SortColumn = 'name',
  sortDir: SortDir = 'asc',
): Promise<PagedModel<Tenant>> {
  const params = new URLSearchParams({ page: String(page), size: String(size), sort: `${sortColumn},${sortDir}` });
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
