import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../src/auth/AuthContext';
import LoginPage from '../../src/auth/LoginPage';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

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
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/login', href: '' });
    fetchMock.mockReset();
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
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      token: 't', expiresAt: new Date(Date.now() + 60_000).toISOString(),
      userId: 1, tenantId: 1, email: 'fred@aol.com', roles: [],
    }));
    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'fred@aol.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'changeme' } });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => expect(screen.getByText('companies-page')).toBeInTheDocument());
    expect(localStorage.getItem('crm.session')).toContain('"token":"t"');
  });

  it('shows the friendly error on 401', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { message: 'bad' }));
    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'x@y.test' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => expect(screen.getByText(/invalid email or password/i)).toBeInTheDocument());
  });

  it('shows the generic fallback when login throws a non-Error value', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject('weird string'));
    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'x@y.test' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'pw' } });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => expect(screen.getByText(/login failed/i)).toBeInTheDocument());
  });

  it('shows the raw error message on a non-401 failure', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'server boom' }));
    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'x@y.test' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'pw' } });
    fireEvent.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => expect(screen.getByText(/server boom/i)).toBeInTheDocument());
  });
});
