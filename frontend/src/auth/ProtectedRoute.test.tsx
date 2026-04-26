import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider } from './AuthContext';
import { ProtectedRoute } from './ProtectedRoute';
import { writeSession } from './session';

function renderWithRoutes(initialPath: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<div>login-page</div>} />
          <Route path="/secret" element={<ProtectedRoute><div>secret-page</div></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => localStorage.clear());

  it('redirects to /login when not authenticated', () => {
    renderWithRoutes('/secret');
    expect(screen.getByText('login-page')).toBeInTheDocument();
  });

  it('renders the protected children when authenticated', () => {
    writeSession({
      token: 't', expiresAt: new Date(Date.now() + 60_000).toISOString(),
      userId: 1, tenantId: 1, tenantSlug: 'demo', email: 'demo@demo.test', role: 'OWNER',
    });
    renderWithRoutes('/secret');
    expect(screen.getByText('secret-page')).toBeInTheDocument();
  });
});
