import { useEffect, useMemo, useRef } from 'react';
import { Alert, Badge, Button, Container, Spinner, Table } from 'react-bootstrap';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteDeal, listDeals, unarchiveDeal } from './api';

const PAGE_SIZE = 20;

export default function DealsListPage({ archived = false }: { archived?: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const sentinelRef = useRef<HTMLTableRowElement | null>(null);

  const isArchivedView = archived || location.pathname === '/deals/archived';

  const dealsQ = useInfiniteQuery({
    queryKey: ['deals', { archived: isArchivedView }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listDeals({ archived: isArchivedView, page: pageParam, size: PAGE_SIZE }),
    getNextPageParam: (last) =>
      last.page.number + 1 < last.page.totalPages ? last.page.number + 1 : undefined,
  });

  const rows = useMemo(
    () => dealsQ.data?.pages.flatMap((p) => p.content) ?? [],
    [dealsQ.data],
  );

  const fetchNextPage = dealsQ.fetchNextPage;
  useEffect(() => {
    if (!dealsQ.hasNextPage) return;
    let inflight = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      if (inflight) return;
      inflight = true;
      fetchNextPage().finally(() => { inflight = false; });
    });
    observer.observe(sentinelRef.current!);
    return () => observer.disconnect();
  }, [dealsQ.hasNextPage, fetchNextPage]);

  const del = useMutation({
    mutationFn: (id: number) => deleteDeal(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['deals'] }),
  });

  const unarchive = useMutation({
    mutationFn: (id: number) => unarchiveDeal(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['deals'] }),
  });

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0">
          <i className={`bi ${isArchivedView ? 'bi-archive' : 'bi-cash-coin'} me-2`}></i>
          {isArchivedView ? 'Archived Deals' : 'Deals'}
        </h1>
        <div>
          <Link to="/deals" className="btn btn-sm btn-secondary me-2">
            <i className="bi bi-kanban me-1"></i>Board
          </Link>
          {!isArchivedView && (
            <>
              <Link to="/deals/archived" className="btn btn-sm btn-secondary me-2">
                <i className="bi bi-archive me-1"></i>Archived
              </Link>
              <Button size="sm" variant="primary" onClick={() => navigate('/deals/new')}>
                <i className="bi bi-plus-lg me-1"></i>New
              </Button>
            </>
          )}
        </div>
      </div>

      {dealsQ.isLoading && <Spinner animation="border" />}
      {dealsQ.isError && <Alert variant="danger">{(dealsQ.error as Error).message}</Alert>}

      {dealsQ.data && (
        <Table hover responsive>
          <thead>
            <tr>
              <th>Name</th>
              <th>Stage</th>
              <th className="text-end">Amount</th>
              <th>Expected close</th>
              <th className="text-end" style={{ width: 1 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={5} className="text-center text-muted">No deals.</td></tr>
            )}
            {rows.map((d) => (
              <tr key={d.id}>
                <td><Link to={`/deals/${d.id}`}>{d.name}</Link></td>
                <td><Badge bg="info">{d.dealStageName}</Badge></td>
                <td className="text-end">
                  {d.amount != null
                    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(d.amount)
                    : '—'}
                </td>
                <td>{d.expectedCloseDate || '—'}</td>
                <td className="text-end text-nowrap">
                  {isArchivedView ? (
                    <Button
                      size="sm"
                      variant="primary"
                      className="me-1"
                      onClick={() => unarchive.mutate(d.id)}
                    ><i className="bi bi-arrow-up-circle me-1"></i>Unarchive</Button>
                  ) : (
                    <Link
                      to={`/deals/${d.id}/edit`}
                      className="btn btn-sm btn-primary me-1"
                    ><i className="bi bi-pencil-square me-1"></i>Edit</Link>
                  )}
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      if (window.confirm(`Delete "${d.name}"?`)) del.mutate(d.id);
                    }}
                  ><i className="bi bi-trash me-1"></i>Delete</Button>
                </td>
              </tr>
            ))}
            {dealsQ.hasNextPage && (
              <tr ref={sentinelRef} data-testid="deals-scroll-sentinel">
                <td colSpan={5} className="text-center text-muted py-3">
                  {dealsQ.isFetchingNextPage
                    ? <Spinner animation="border" size="sm" />
                    : 'Scroll for more…'}
                </td>
              </tr>
            )}
          </tbody>
        </Table>
      )}
    </Container>
  );
}
