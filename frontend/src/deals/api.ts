import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface DealStage {
  id: number;
  name: string;
  position: number;
  closed: boolean;
}

export interface Deal {
  id: number;
  name: string;
  companyId: number;
  dealStageId: number;
  dealStageName: string;
  ownerId: number;
  leadId: number | null;
  amount: number | null;
  expectedCloseDate: string | null;
  position: number;
  archivedAt: string | null;
  contactIds: number[];
  createdAt: string;
  updatedAt: string;
}

interface RawDeal extends Omit<Deal, 'amount'> {
  amount: number | string | null;
}

function normalize(d: RawDeal): Deal {
  return {
    ...d,
    amount: d.amount == null ? null : Number(d.amount),
  };
}

async function pagedNormalize(promise: Promise<PagedModel<RawDeal>>): Promise<PagedModel<Deal>> {
  const raw = await promise;
  return { ...raw, content: raw.content.map(normalize) };
}

export interface DealCreateInput {
  name: string;
  companyId: number;
  dealStageId: number;
  ownerId: number;
  amount?: number;
  expectedCloseDate?: string;
  leadId?: number;
  contactIds?: number[];
}

export interface DealUpdateInput {
  name: string;
  companyId: number;
  dealStageId: number;
  ownerId: number;
  amount?: number;
  expectedCloseDate?: string;
  contactIds?: number[];
}

export interface DealMoveInput {
  dealStageId: number;
  position: number;
}

export function listDeals(params: {
  archived?: boolean;
  page?: number;
  size?: number;
} = {}): Promise<PagedModel<Deal>> {
  const sp = new URLSearchParams({
    page: String(params.page ?? 0),
    size: String(params.size ?? 20),
    sort: 'createdAt,desc',
  });
  if (params.archived) sp.set('archived', 'true');
  return pagedNormalize(api<PagedModel<RawDeal>>(`/api/v1/deals?${sp}`));
}

export async function listBoardDeals(): Promise<Deal[]> {
  const raw = await api<RawDeal[]>('/api/v1/deals/board');
  return raw.map(normalize);
}

export async function getDeal(id: number): Promise<Deal> {
  return normalize(await api<RawDeal>(`/api/v1/deals/${id}`));
}

export async function createDeal(input: DealCreateInput): Promise<Deal> {
  return normalize(await api<RawDeal>('/api/v1/deals', {
    method: 'POST',
    body: JSON.stringify(input),
  }));
}

export async function updateDeal(id: number, input: DealUpdateInput): Promise<Deal> {
  return normalize(await api<RawDeal>(`/api/v1/deals/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  }));
}

export async function moveDeal(id: number, input: DealMoveInput): Promise<Deal> {
  return normalize(await api<RawDeal>(`/api/v1/deals/${id}/move`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  }));
}

export async function archiveDeal(id: number): Promise<Deal> {
  return normalize(await api<RawDeal>(`/api/v1/deals/${id}/archive`, { method: 'POST' }));
}

export async function unarchiveDeal(id: number): Promise<Deal> {
  return normalize(await api<RawDeal>(`/api/v1/deals/${id}/unarchive`, { method: 'POST' }));
}

export function deleteDeal(id: number): Promise<void> {
  return api(`/api/v1/deals/${id}`, { method: 'DELETE' });
}

export async function listDealsForCompany(companyId: number): Promise<Deal[]> {
  const raw = await api<RawDeal[]>(`/api/v1/companies/${companyId}/deals`);
  return raw.map(normalize);
}

export async function listDealsForContact(contactId: number): Promise<Deal[]> {
  const raw = await api<RawDeal[]>(`/api/v1/contacts/${contactId}/deals`);
  return raw.map(normalize);
}

export function listDealStages(): Promise<DealStage[]> {
  return api<DealStage[]>('/api/v1/deal-stages');
}
