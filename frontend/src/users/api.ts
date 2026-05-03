import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface TenantUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  createdAt: string;
  updatedAt: string;
}

export interface TenantUserCreateInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface TenantUserUpdateInput {
  email: string;
  password?: string;
  firstName: string;
  lastName: string;
}

export type SortDir = 'asc' | 'desc';

export async function listTenantUsers(
  q: string,
  page = 0,
  size = 20,
  sort: SortDir = 'asc',
): Promise<PagedModel<TenantUser>> {
  const params = new URLSearchParams({ page: String(page), size: String(size), sort: `email,${sort}` });
  if (q.trim()) params.set('q', q.trim());
  return api<PagedModel<TenantUser>>(`/api/v1/tenant/users?${params}`);
}

export function createTenantUser(input: TenantUserCreateInput): Promise<TenantUser> {
  return api<TenantUser>('/api/v1/tenant/users', { method: 'POST', body: JSON.stringify(input) });
}

export function updateTenantUser(id: number, input: TenantUserUpdateInput): Promise<TenantUser> {
  return api<TenantUser>(`/api/v1/tenant/users/${id}`, { method: 'PUT', body: JSON.stringify(input) });
}

export function deleteTenantUser(id: number): Promise<void> {
  return api(`/api/v1/tenant/users/${id}`, { method: 'DELETE' });
}
