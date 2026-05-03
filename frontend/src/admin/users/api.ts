import { api } from '../../api/client';
import type { PagedModel } from '../../api/client';

export interface User {
  id: number;
  tenantId: number;
  tenantName: string;
  email: string;
  firstName: string;
  lastName: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserCreateInput {
  tenantId: number;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface UserUpdateInput {
  tenantId: number;
  email: string;
  password?: string;
  firstName: string;
  lastName: string;
}

export type SortDir = 'asc' | 'desc';

export async function listUsers(
  q: string,
  tenantId: number | null,
  page = 0,
  size = 20,
  sort: SortDir = 'asc',
): Promise<PagedModel<User>> {
  const params = new URLSearchParams({ page: String(page), size: String(size), sort: `email,${sort}` });
  if (q.trim()) params.set('q', q.trim());
  if (tenantId != null) params.set('tenantId', String(tenantId));
  return api<PagedModel<User>>(`/api/v1/users?${params}`);
}

export function createUser(input: UserCreateInput): Promise<User> {
  return api<User>('/api/v1/users', { method: 'POST', body: JSON.stringify(input) });
}

export function updateUser(id: number, input: UserUpdateInput): Promise<User> {
  return api<User>(`/api/v1/users/${id}`, { method: 'PUT', body: JSON.stringify(input) });
}

export function deleteUser(id: number): Promise<void> {
  return api(`/api/v1/users/${id}`, { method: 'DELETE' });
}
