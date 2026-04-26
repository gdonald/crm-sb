import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../src/auth/AuthContext';
import LoginPage from '../../src/auth/LoginPage';
import { http, HttpResponse, server } from '../msw/server';

function renderLogin(initialPath = '/login') {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/companies" element={<div>companies-page</div>} />
          <Route path="/dashboard" element={<div>dashboard-page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('location', { ...window.location, pathname: '/login', href: window.location.href });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders all required form fields', () => {
    renderLogin();
    expect(screen.queryByLabelText(/tenant/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^login$/i })).toBeInTheDocument();
  });

  it('signs in successfully and navigates to /companies', async () => {
    server.use(http.post('/api/v1/auth/login', () => HttpResponse.json({
      token: 't', expiresAt: new Date(Date.now() + 60_000).toISOString(),
      userId: 1, tenantId: 1, email: 'fred@aol.com', roles: [],
    })));
    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'fred@aol.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'changeme' } });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => expect(screen.getByText('companies-page')).toBeInTheDocument());
    expect(localStorage.getItem('crm.session')).toContain('"token":"t"');
  });

  it('shows the friendly error on 401', async () => {
    server.use(http.post('/api/v1/auth/login', () =>
      HttpResponse.json({ message: 'bad' }, { status: 401 })));
    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'x@y.test' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => expect(screen.getByText(/invalid email or password/i)).toBeInTheDocument());
  });

  it('shows the generic fallback when login throws a non-Error value', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementationOnce(() => Promise.reject('weird string')));
    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'x@y.test' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'pw' } });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => expect(screen.getByText(/login failed/i)).toBeInTheDocument());
  });

  it('shows the raw error message on a non-401 failure', async () => {
    server.use(http.post('/api/v1/auth/login', () =>
      HttpResponse.json({ message: 'server boom' }, { status: 500 })));
    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'x@y.test' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'pw' } });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => expect(screen.getByText(/server boom/i)).toBeInTheDocument());
  });
});
