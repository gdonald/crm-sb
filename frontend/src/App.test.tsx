import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import { writeSession } from './auth/session';

function renderApp(initialPath = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialPath]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const session = {
  token: 't', expiresAt: new Date(Date.now() + 60_000).toISOString(),
  userId: 1, tenantId: 1, email: 'fred@aol.com',
};

describe('App (unauthenticated)', () => {
  beforeEach(() => {
    window.localStorage.removeItem('crm.session');
  });

  it('navbar shows Sign in / Sign up links and hides protected nav', () => {
    renderApp();
    expect(screen.getByRole('link', { name: /^CRM$/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Sign in$/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Sign up$/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Companies$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Contacts$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Forms$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Tenants$/ })).not.toBeInTheDocument();
  });

  it('visiting / redirects to the sign-in page', () => {
    renderApp('/');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('visiting a protected route redirects to the sign-in page', () => {
    renderApp('/companies');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('an unmatched route falls back to the home redirect', () => {
    renderApp('/this-does-not-exist');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });
});

describe('App (authenticated)', () => {
  beforeEach(() => {
    window.localStorage.removeItem('crm.session');
    writeSession(session);
  });

  it('navbar shows the user dropdown with email', () => {
    renderApp('/login');
    expect(screen.getByText(/fred@aol\.com/)).toBeInTheDocument();
  });

  it('clicking Sign out clears the session', () => {
    renderApp('/login');
    fireEvent.click(screen.getByText(/fred@aol\.com/));
    fireEvent.click(screen.getByText(/sign out/i));
    expect(window.localStorage.getItem('crm.session')).toBeNull();
  });

  it('visiting / redirects to /companies when authenticated', () => {
    renderApp('/');
    expect(screen.getByRole('heading', { name: /^companies$/i })).toBeInTheDocument();
  });

  it('navbar shows the Tenants link when authenticated', () => {
    renderApp('/login');
    expect(screen.getByRole('link', { name: /^Tenants$/ })).toBeInTheDocument();
  });
});
