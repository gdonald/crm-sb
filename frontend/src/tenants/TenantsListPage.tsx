import { useState } from 'react';
import { Alert, Button, Container, Form, Pagination, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listTenants } from './api';

export default function TenantsListPage() {
  const [q, setQ] = useState('');
  const [pendingQ, setPendingQ] = useState('');
  const [page, setPage] = useState(0);

  const query = useQuery({
    queryKey: ['tenants', { q, page }],
    queryFn: () => listTenants(q, page),
  });

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0">Tenants</h1>
        <Link to="/tenants/new" className="btn btn-sm btn-primary"><i className="bi bi-plus-lg me-1"></i>New tenant</Link>
      </div>

      <Form
        className="mb-3 d-flex gap-2"
        onSubmit={(e) => { e.preventDefault(); setPage(0); setQ(pendingQ); }}
      >
        <Form.Control
          placeholder="Search by name…"
          value={pendingQ}
          onChange={(e) => setPendingQ(e.target.value)}
        />
        <Button size="sm" type="submit" variant="secondary" className="text-nowrap"><i className="bi bi-search me-1"></i>Search</Button>
      </Form>

      {query.isLoading && <Spinner animation="border" />}
      {query.isError && <Alert variant="danger">{(query.error as Error).message}</Alert>}

      {query.data && (
        <>
          <Table hover responsive>
            <thead>
              <tr>
                <th>Name</th>
              </tr>
            </thead>
            <tbody>
              {query.data.content.length === 0 && (
                <tr><td className="text-center text-muted">No tenants yet.</td></tr>
              )}
              {query.data.content.map((t) => (
                <tr key={t.id}>
                  <td><Link to={`/tenants/${t.id}`}>{t.name}</Link></td>
                </tr>
              ))}
            </tbody>
          </Table>

          {query.data.page.totalPages > 1 && (
            <Pagination>
              <Pagination.Prev disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} />
              <Pagination.Item active>{page + 1} / {query.data.page.totalPages}</Pagination.Item>
              <Pagination.Next
                disabled={page + 1 >= query.data.page.totalPages}
                onClick={() => setPage((p) => p + 1)}
              />
            </Pagination>
          )}
        </>
      )}
    </Container>
  );
}
