import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { writeSession } from '../src/auth/session';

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
  userId: 1, tenantId: 1, email: 'fred@aol.com', roles: [],
};

const adminSession = { ...session, email: 'admin@aol.com', roles: ['Admin'] };

describe('App (unauthenticated)', () => {
  beforeEach(() => {
    window.localStorage.removeItem('crm.session');
  });

  it('navbar shows Login / Sign Up links and hides protected nav', () => {
    renderApp();
    expect(screen.getByRole('link', { name: /^CRM$/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Login$/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Sign Up$/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Companies$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Contacts$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Followups$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Forms$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Tenants$/ })).not.toBeInTheDocument();
  });

  it('visiting / redirects to the login page', () => {
    renderApp('/');
    expect(screen.getByRole('heading', { name: /^login$/i })).toBeInTheDocument();
  });

  it('visiting a protected route redirects to the login page', () => {
    renderApp('/companies');
    expect(screen.getByRole('heading', { name: /^login$/i })).toBeInTheDocument();
  });

  it('an unmatched route falls back to the home redirect', () => {
    renderApp('/this-does-not-exist');
    expect(screen.getByRole('heading', { name: /^login$/i })).toBeInTheDocument();
  });
});

describe('App (authenticated, non-admin)', () => {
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

  it('renders inside the user-shell wrapper', () => {
    const { container } = renderApp('/');
    expect(container.querySelector('.user-shell')).toBeInTheDocument();
    expect(container.querySelector('.admin-shell')).not.toBeInTheDocument();
  });

  it('navbar does NOT show a Tenants link', () => {
    renderApp('/login');
    expect(screen.queryByRole('link', { name: /^Tenants$/ })).not.toBeInTheDocument();
  });

  it('user dropdown does NOT show an Admin link', () => {
    renderApp('/login');
    fireEvent.click(screen.getByText(/fred@aol\.com/));
    expect(screen.queryByRole('link', { name: /^Admin$/ })).not.toBeInTheDocument();
  });
});

describe('App (authenticated, admin)', () => {
  beforeEach(() => {
    window.localStorage.removeItem('crm.session');
    writeSession(adminSession);
  });

  it('user dropdown shows an Admin link that points at /admin and opens in a new window', () => {
    renderApp('/login');
    fireEvent.click(screen.getByText(/admin@aol\.com/));
    const adminLink = screen.getByRole('link', { name: /^Admin$/ });
    expect(adminLink).toBeInTheDocument();
    expect(adminLink).toHaveAttribute('href', '/admin');
    expect(adminLink).toHaveAttribute('target', '_blank');
    expect(adminLink).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
