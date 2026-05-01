import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface FollowupType {
  id: number;
  name: string;
}

export interface Followup {
  id: number;
  userId: number;
  contactId: number;
  contactName: string;
  followupTypeId: number;
  completed: boolean;
  notes: string;
  whenAt: string;
  createdAt: string;
  updatedAt: string;
}

interface RawFollowup extends Omit<Followup, 'notes' | 'contactName'> {
  contactName: string | null;
  notes: string | null;
}

function normalize(f: RawFollowup): Followup {
  return { ...f, contactName: f.contactName ?? '', notes: f.notes ?? '' };
}

async function pagedNormalize(promise: Promise<PagedModel<RawFollowup>>): Promise<PagedModel<Followup>> {
  const raw = await promise;
  return { ...raw, content: raw.content.map(normalize) };
}

export interface FollowupCreateInput {
  contactId: number;
  followupTypeId: number;
  whenAt: string;
  completed?: boolean;
  notes?: string;
}

export interface FollowupUpdateInput {
  contactId: number;
  followupTypeId: number;
  whenAt: string;
  completed: boolean;
  notes: string;
}

export function listFollowups(params: {
  contactId?: number;
  page?: number;
  size?: number;
} = {}): Promise<PagedModel<Followup>> {
  const sp = new URLSearchParams({
    page: String(params.page ?? 0),
    size: String(params.size ?? 20),
    sort: 'whenAt,desc',
  });
  if (params.contactId) sp.set('contactId', String(params.contactId));
  return pagedNormalize(api<PagedModel<RawFollowup>>(`/api/v1/followups?${sp}`));
}

export async function getFollowup(id: number): Promise<Followup> {
  return normalize(await api<RawFollowup>(`/api/v1/followups/${id}`));
}

export async function createFollowup(input: FollowupCreateInput): Promise<Followup> {
  return normalize(await api<RawFollowup>('/api/v1/followups', {
    method: 'POST',
    body: JSON.stringify(input),
  }));
}

export async function updateFollowup(id: number, input: FollowupUpdateInput): Promise<Followup> {
  return normalize(await api<RawFollowup>(`/api/v1/followups/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  }));
}

export function deleteFollowup(id: number): Promise<void> {
  return api(`/api/v1/followups/${id}`, { method: 'DELETE' });
}

export function listFollowupTypes(): Promise<FollowupType[]> {
  return api<FollowupType[]>('/api/v1/followup-types');
}
