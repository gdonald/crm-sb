import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Admin from '../src/Admin';
import { writeSession } from '../src/auth/session';

function renderAdmin(initialPath = '/admin') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Admin />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const adminSession = {
  token: 't', expiresAt: new Date(Date.now() + 60_000).toISOString(),
  userId: 1, tenantId: 1, email: 'admin@aol.com', roles: ['Admin'],
};

describe('Admin', () => {
  beforeEach(() => {
    window.localStorage.removeItem('crm.session');
    writeSession(adminSession);
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
  });

  it('renders the admin navbar with Tenants, Users, and CRM Admin brand', () => {
    renderAdmin('/admin');
    const nav = screen.getByTestId('admin-navbar');
    expect(within(nav).getByRole('link', { name: /^Tenants$/ })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /^Users$/ })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /^CRM Admin$/ })).toBeInTheDocument();
  });

  it('renders inside the admin-shell wrapper, not the user-shell', () => {
    const { container } = renderAdmin('/admin');
    expect(container.querySelector('.admin-shell')).toBeInTheDocument();
    expect(container.querySelector('.user-shell')).not.toBeInTheDocument();
  });

  it('admin navbar shows the user dropdown with Sign out', () => {
    renderAdmin('/admin');
    fireEvent.click(screen.getByText(/admin@aol\.com/));
    expect(screen.getByText(/sign out/i)).toBeInTheDocument();
  });

  it('Sign out clears the session', () => {
    renderAdmin('/admin');
    fireEvent.click(screen.getByText(/admin@aol\.com/));
    fireEvent.click(screen.getByText(/sign out/i));
    expect(window.localStorage.getItem('crm.session')).toBeNull();
  });

  it('an unmatched URL inside the admin app falls back to /admin', () => {
    renderAdmin('/admin/unknown-page');
    expect(screen.getByTestId('admin-navbar')).toBeInTheDocument();
  });
});
