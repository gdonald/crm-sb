import { api } from '../api/client';
import type { PagedModel } from '../api/client';

export interface LeadStatus {
  id: number;
  name: string;
}

export interface Lead {
  id: number;
  leadStatusId: number;
  leadStatusName: string;
  firstName: string;
  lastName: string;
  companyName: string;
  phone: string;
  email: string;
  converted: boolean;
  createdAt: string;
  updatedAt: string;
}

interface RawLead extends Omit<Lead, 'firstName' | 'companyName' | 'phone' | 'email' | 'leadStatusName'> {
  leadStatusName: string | null;
  firstName: string | null;
  companyName: string | null;
  phone: string | null;
  email: string | null;
}

function normalize(l: RawLead): Lead {
  return {
    ...l,
    leadStatusName: l.leadStatusName ?? '',
    firstName: l.firstName ?? '',
    companyName: l.companyName ?? '',
    phone: l.phone ?? '',
    email: l.email ?? '',
  };
}

async function pagedNormalize(promise: Promise<PagedModel<RawLead>>): Promise<PagedModel<Lead>> {
  const raw = await promise;
  return { ...raw, content: raw.content.map(normalize) };
}

export interface LeadCreateInput {
  firstName?: string;
  lastName: string;
  companyName?: string;
  phone?: string;
  email?: string;
  leadStatusId?: number;
}

export interface LeadUpdateInput {
  firstName?: string;
  lastName: string;
  companyName?: string;
  phone?: string;
  email?: string;
  leadStatusId: number;
}

export interface LeadConvertResult {
  leadId: number;
  companyId: number;
  contactId: number;
}

export function listLeads(params: {
  leadStatusId?: number;
  page?: number;
  size?: number;
} = {}): Promise<PagedModel<Lead>> {
  const sp = new URLSearchParams({
    page: String(params.page ?? 0),
    size: String(params.size ?? 20),
    sort: 'createdAt,desc',
  });
  if (params.leadStatusId) sp.set('leadStatusId', String(params.leadStatusId));
  return pagedNormalize(api<PagedModel<RawLead>>(`/api/v1/leads?${sp}`));
}

export async function getLead(id: number): Promise<Lead> {
  return normalize(await api<RawLead>(`/api/v1/leads/${id}`));
}

export async function createLead(input: LeadCreateInput): Promise<Lead> {
  return normalize(await api<RawLead>('/api/v1/leads', {
    method: 'POST',
    body: JSON.stringify(input),
  }));
}

export async function updateLead(id: number, input: LeadUpdateInput): Promise<Lead> {
  return normalize(await api<RawLead>(`/api/v1/leads/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  }));
}

export function deleteLead(id: number): Promise<void> {
  return api(`/api/v1/leads/${id}`, { method: 'DELETE' });
}

export function convertLead(id: number): Promise<LeadConvertResult> {
  return api<LeadConvertResult>(`/api/v1/leads/${id}/convert`, { method: 'POST' });
}

export function listLeadStatuses(): Promise<LeadStatus[]> {
  return api<LeadStatus[]>('/api/v1/lead-statuses');
}
