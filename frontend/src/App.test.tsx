import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';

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
  });

  it('visiting / redirects to the sign-in page', () => {
    renderApp('/');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('visiting a protected route redirects to the sign-in page', () => {
    renderApp('/companies');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });
});
