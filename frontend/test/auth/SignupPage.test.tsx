import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../src/auth/AuthContext';
import SignupPage from '../../src/auth/SignupPage';

const fetchMock = vi.fn();
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderSignup() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/signup']}>
        <Routes>
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/companies" element={<div>companies-page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('SignupPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/signup', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the form fields', () => {
    renderSignup();
    expect(screen.getByLabelText(/^company$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
  });

  it('creates a tenant and navigates to /companies', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {
      token: 't', expiresAt: new Date(Date.now() + 60_000).toISOString(),
      userId: 1, tenantId: 1, email: 'a@b.test', roles: [],
    }));
    renderSignup();

    fireEvent.change(screen.getByLabelText(/^company$/i), { target: { value: 'Acme Co' } });
    fireEvent.change(screen.getByLabelText(/^first name$/i), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText(/^last name$/i), { target: { value: 'Lovelace' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'a@b.test' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(screen.getByText('companies-page')).toBeInTheDocument());
  });

  it('shows the generic fallback when signup throws a non-Error value', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject('weird string'));
    renderSignup();

    fireEvent.change(screen.getByLabelText(/^company$/i), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText(/^first name$/i), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText(/^last name$/i), { target: { value: 'Y' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'a@b.test' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(screen.getByText(/signup failed/i)).toBeInTheDocument());
  });

  it('shows the error message when signup fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(409, { message: 'tenant name already taken' }));
    renderSignup();

    fireEvent.change(screen.getByLabelText(/^company$/i), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText(/^first name$/i), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText(/^last name$/i), { target: { value: 'Lovelace' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'a@b.test' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'hunter2hunter2' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(screen.getByText(/tenant name already taken/i)).toBeInTheDocument());
  });
});
