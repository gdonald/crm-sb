import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import DealBoard from '../../src/deals/DealBoard';
import { jsonResponse, renderWithProviders } from '../test-utils';

interface CapturedDnd {
  onDragStart?: (e: { active: { id: string | number } }) => void;
  onDragEnd?: (e: { active: { id: string | number }; over: { id: string | number } | null }) => void;
}
const dnd: CapturedDnd = {};

let droppableIsOver = false;
vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>();
  return {
    ...actual,
    DndContext: ({ children, onDragStart, onDragEnd }: {
      children: React.ReactNode;
      onDragStart?: CapturedDnd['onDragStart'];
      onDragEnd?: CapturedDnd['onDragEnd'];
    }) => {
      dnd.onDragStart = onDragStart;
      dnd.onDragEnd = onDragEnd;
      return <>{children}</>;
    },
    DragOverlay: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    useDroppable: () => ({
      setNodeRef: () => {},
      isOver: droppableIsOver,
    }),
  };
});

let sortableIsDragging = false;
vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/sortable')>();
  return {
    ...actual,
    useSortable: () => ({
      attributes: {},
      listeners: {},
      setNodeRef: () => {},
      transform: null,
      transition: null,
      isDragging: sortableIsDragging,
    }),
  };
});

const fetchMock = vi.fn();

const STAGES = [
  { id: 1, name: 'Discovery', position: 0, closed: false },
  { id: 2, name: 'Proposal', position: 1, closed: false },
  { id: 3, name: 'Closed Won', position: 2, closed: true },
];

function deal(overrides: Partial<{
  id: number; name: string; companyId: number; dealStageId: number; dealStageName: string;
  ownerId: number; amount: string | number | null; expectedCloseDate: string | null; position: number;
  archivedAt: string | null;
}> = {}) {
  return {
    id: overrides.id ?? 1,
    name: overrides.name ?? 'A Deal',
    companyId: overrides.companyId ?? 10,
    dealStageId: overrides.dealStageId ?? 1,
    dealStageName: overrides.dealStageName ?? 'Discovery',
    ownerId: overrides.ownerId ?? 5,
    leadId: null,
    amount: overrides.amount === undefined ? '1000' : overrides.amount,
    expectedCloseDate: overrides.expectedCloseDate === undefined ? '2026-12-31' : overrides.expectedCloseDate,
    position: overrides.position ?? 0,
    archivedAt: overrides.archivedAt ?? null,
    contactIds: [],
    createdAt: '2026-05-01T00:00:00Z',
    updatedAt: '2026-05-01T00:00:00Z',
  };
}

function renderBoard() {
  return renderWithProviders(
    <Routes>
      <Route path="/deals" element={<DealBoard />} />
      <Route path="/deals/new" element={<div>NewDealPage</div>} />
    </Routes>,
    '/deals',
  );
}

beforeEach(() => {
  dnd.onDragStart = undefined;
  dnd.onDragEnd = undefined;
  sortableIsDragging = false;
  droppableIsOver = false;
});

describe('DealBoard', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { ...window.location, pathname: '/deals', href: '' });
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders columns in stage order with deal cards in position order', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [
          deal({ id: 1, name: 'A', dealStageId: 1, position: 1 }),
          deal({ id: 2, name: 'B', dealStageId: 1, position: 0 }),
          deal({ id: 3, name: 'Won 1', dealStageId: 3, position: 0 }),
        ]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Discovery');

    const discoveryColumn = screen.getByTestId('column-1');
    const cards = within(discoveryColumn).getAllByTestId(/^deal-/);
    expect(cards.map((c) => c.getAttribute('data-testid'))).toEqual(['deal-2', 'deal-1']);

    expect(screen.getByText('Proposal')).toBeInTheDocument();
    const proposalColumn = screen.getByTestId('column-2');
    expect(within(proposalColumn).getByText(/drop deals here/i)).toBeInTheDocument();
  });

  it('shows error when stages query fails', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(500, { message: 'stages boom' }));
      if (String(url) === '/api/v1/deals/board') return Promise.resolve(jsonResponse(200, []));
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    expect(await screen.findByText(/stages boom/i)).toBeInTheDocument();
  });

  it('archive button on closed-stage card opens a confirmation modal that posts to the archive endpoint', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [
          deal({ id: 9, name: 'Won Deal', dealStageId: 3, position: 0 }),
        ]));
      }
      if (init?.method === 'POST' && String(url).includes('/archive')) {
        return Promise.resolve(jsonResponse(200, deal({ id: 9, archivedAt: '2026-05-02T00:00:00Z' })));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Won Deal');

    fireEvent.click(screen.getByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^archive$/i }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url, init]) =>
        String(url) === '/api/v1/deals/9/archive' && init?.method === 'POST')).toBe(true);
    });
  });

  it('clicking New opens the new-deal modal', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') return Promise.resolve(jsonResponse(200, []));
      if (String(url).startsWith('/api/v1/companies?')) {
        return Promise.resolve(jsonResponse(200, { content: [], page: { size: 200, number: 0, totalElements: 0, totalPages: 0 } }));
      }
      if (String(url).startsWith('/api/v1/tenant/users')) {
        return Promise.resolve(jsonResponse(200, { content: [], page: { size: 200, number: 0, totalElements: 0, totalPages: 0 } }));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Discovery');
    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByLabelText(/^name$/i)).toBeInTheDocument();
  });

  it('onDragStart picks the active deal and onDragEnd PATCHes the move endpoint', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [
          deal({ id: 1, dealStageId: 1, position: 0 }),
          deal({ id: 2, name: 'B', dealStageId: 2, position: 0 }),
        ]));
      }
      if (init?.method === 'PATCH' && String(url).includes('/move')) {
        return Promise.resolve(jsonResponse(200, deal({ id: 1, dealStageId: 2, position: 1 })));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('A Deal'); // wait for board to render

    expect(typeof dnd.onDragStart).toBe('function');
    expect(typeof dnd.onDragEnd).toBe('function');

    act(() => dnd.onDragStart!({ active: { id: 1 } }));
    act(() => dnd.onDragEnd!({ active: { id: 1 }, over: { id: 'stage-2' } }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([u, init]) =>
        String(u) === '/api/v1/deals/1/move' && init?.method === 'PATCH')).toBe(true);
    });
  });

  it('onDragEnd is a no-op when over is null', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [deal({ id: 1, dealStageId: 1, position: 0 })]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('A Deal');
    act(() => dnd.onDragEnd!({ active: { id: 1 }, over: null }));
    await new Promise((r) => setTimeout(r, 30));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('onDragStart is a no-op when active id is unknown', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [deal({ id: 1, dealStageId: 1, position: 0 })]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('A Deal');
    act(() => dnd.onDragStart!({ active: { id: 999 } }));
    // no error means the if(d) guard worked
    expect(screen.getByText('A Deal')).toBeInTheDocument();
  });

  it('shows error when move mutation fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [
          deal({ id: 1, dealStageId: 1, position: 0 }),
        ]));
      }
      if (init?.method === 'PATCH' && String(url).includes('/move')) {
        return Promise.resolve(jsonResponse(500, { message: 'move boom' }));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('A Deal');
    act(() => dnd.onDragEnd!({ active: { id: 1 }, over: { id: 'stage-2' } }));
    expect(await screen.findByText(/move boom/i)).toBeInTheDocument();
  });

  it('renders deal cards with no amount when amount is null', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [
          deal({ id: 1, name: 'NoMoney', dealStageId: 1, position: 0, amount: null }),
        ]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('NoMoney');
    // currency text "$" should not appear
    expect(screen.queryByText(/\$/)).not.toBeInTheDocument();
  });

  it('applies dragging opacity when useSortable reports isDragging=true', async () => {
    sortableIsDragging = true;
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [deal({ id: 1, dealStageId: 1, position: 0 })]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    const card = await screen.findByTestId('deal-1');
    expect(card.style.opacity).toBe('0.4');
  });

  it('submitting the new-deal modal POSTs and closes the modal', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') return Promise.resolve(jsonResponse(200, []));
      if (String(url).startsWith('/api/v1/companies?')) {
        return Promise.resolve(jsonResponse(200, { content: [{ id: 10, name: 'Acme', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', contactCount: 0 }], page: { size: 200, number: 0, totalElements: 1, totalPages: 1 } }));
      }
      if (String(url).startsWith('/api/v1/tenant/users')) {
        return Promise.resolve(jsonResponse(200, { content: [{ id: 5, email: 'owner@example.test', firstName: 'O', lastName: 'X', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z' }], page: { size: 200, number: 0, totalElements: 1, totalPages: 1 } }));
      }
      if (init?.method === 'POST' && String(url) === '/api/v1/deals') {
        return Promise.resolve(jsonResponse(201, deal({ id: 99, name: 'Made' })));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Discovery');
    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(await within(dialog).findByLabelText(/^name$/i), { target: { value: 'Made' } });
    const company = within(dialog).getByLabelText(/^company$/i) as HTMLInputElement;
    fireEvent.focus(company);
    fireEvent.change(company, { target: { value: 'Acme' } });
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    fireEvent.change(within(dialog).getByLabelText(/^stage$/i), { target: { value: '1' } });
    const owner = within(dialog).getByLabelText(/^owner$/i) as HTMLInputElement;
    fireEvent.focus(owner);
    fireEvent.change(owner, { target: { value: 'owner@example.test' } });
    fireEvent.click(await within(dialog).findByRole('option', { name: /owner@example.test/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows "Saving…" while the new-deal modal save is in flight', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') return Promise.resolve(jsonResponse(200, []));
      if (String(url).startsWith('/api/v1/companies?')) {
        return Promise.resolve(jsonResponse(200, { content: [{ id: 10, name: 'Acme', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z', contactCount: 0 }], page: { size: 200, number: 0, totalElements: 1, totalPages: 1 } }));
      }
      if (String(url).startsWith('/api/v1/tenant/users')) {
        return Promise.resolve(jsonResponse(200, { content: [{ id: 5, email: 'owner@example.test', firstName: 'O', lastName: 'X', createdAt: '2026-05-01T00:00:00Z', updatedAt: '2026-05-01T00:00:00Z' }], page: { size: 200, number: 0, totalElements: 1, totalPages: 1 } }));
      }
      if (init?.method === 'POST' && String(url) === '/api/v1/deals') return new Promise(() => {});
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Discovery');
    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(await within(dialog).findByLabelText(/^name$/i), { target: { value: 'X' } });
    const company = within(dialog).getByLabelText(/^company$/i) as HTMLInputElement;
    fireEvent.focus(company);
    fireEvent.change(company, { target: { value: 'Acme' } });
    fireEvent.click(await within(dialog).findByRole('option', { name: 'Acme' }));
    fireEvent.change(within(dialog).getByLabelText(/^stage$/i), { target: { value: '1' } });
    const owner = within(dialog).getByLabelText(/^owner$/i) as HTMLInputElement;
    fireEvent.focus(owner);
    fireEvent.change(owner, { target: { value: 'owner@example.test' } });
    fireEvent.click(await within(dialog).findByRole('option', { name: /owner@example.test/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^save$/i }));
    expect(await within(dialog).findByRole('button', { name: /saving/i })).toBeDisabled();
  });

  it('shows the archive error inside the modal when the archive POST fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [
          deal({ id: 9, name: 'Won Deal', dealStageId: 3, position: 0 }),
        ]));
      }
      if (init?.method === 'POST' && String(url).includes('/archive')) {
        return Promise.resolve(jsonResponse(409, { message: 'archive blew up' }));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Won Deal');
    fireEvent.click(screen.getByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^archive$/i }));
    expect(await within(dialog).findByText(/archive blew up/i)).toBeInTheDocument();
  });

  it('shows the drop hover style when a column is being dragged over', async () => {
    droppableIsOver = true;
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') return Promise.resolve(jsonResponse(200, []));
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Discovery');
    const column = screen.getByTestId('column-1');
    expect(column.querySelector('.bg-body-tertiary')).not.toBeNull();
  });

  it('shows "Archiving…" while archive is pending in the modal', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [
          deal({ id: 9, name: 'Won Deal', dealStageId: 3, position: 0 }),
        ]));
      }
      if (init?.method === 'POST' && String(url).includes('/archive')) return new Promise(() => {});
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Won Deal');
    fireEvent.click(screen.getByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^archive$/i }));
    expect(await within(dialog).findByRole('button', { name: /archiving/i })).toBeDisabled();
  });

  it('clicking the modal close X on the archive modal closes it', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [
          deal({ id: 9, name: 'Won Deal', dealStageId: 3, position: 0 }),
        ]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Won Deal');
    fireEvent.click(screen.getByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText(/^close$/i));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('cancel button on the archive modal closes it without calling the API', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [
          deal({ id: 9, name: 'Won Deal', dealStageId: 3, position: 0 }),
        ]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('Won Deal');
    fireEvent.click(screen.getByRole('button', { name: /^archive$/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([url, init]) =>
      String(url).includes('/archive') && init?.method === 'POST')).toBe(false);
  });

  it('non-closed columns have no archive button', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (String(url).startsWith('/api/v1/deal-stages')) return Promise.resolve(jsonResponse(200, STAGES));
      if (String(url) === '/api/v1/deals/board') {
        return Promise.resolve(jsonResponse(200, [deal({ id: 1, dealStageId: 1, position: 0 })]));
      }
      return Promise.resolve(jsonResponse(404, {}));
    });
    renderBoard();
    await screen.findByText('A Deal');
    expect(screen.queryByRole('button', { name: /archive/i })).not.toBeInTheDocument();
  });
});
