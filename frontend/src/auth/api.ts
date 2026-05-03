import { api } from '../api/client';
import type { Session } from './session';

export interface SignupRequest {
  tenantName: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export function signup(req: SignupRequest): Promise<Session> {
  return api<Session>('/api/v1/auth/signup', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export function login(req: LoginRequest): Promise<Session> {
  return api<Session>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}
