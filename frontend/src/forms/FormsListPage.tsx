import { useState } from 'react';
import { Alert, Container, Pagination, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listForms } from './api';

export default function FormsListPage() {
  const [page, setPage] = useState(0);

  const query = useQuery({
    queryKey: ['forms', { page }],
    queryFn: () => listForms(page),
  });

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-ui-checks me-2"></i>Forms</h1>
        <Link to="/forms/new" className="btn btn-sm btn-primary"><i className="bi bi-plus-lg me-1"></i>New form</Link>
      </div>

      {query.isLoading && <Spinner animation="border" />}
      {query.isError && <Alert variant="danger">{(query.error as Error).message}</Alert>}

      {query.data && (
        <>
          <Table hover responsive>
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {query.data.content.length === 0 && (
                <tr><td colSpan={4} className="text-center text-muted">No forms yet.</td></tr>
              )}
              {query.data.content.map((f) => (
                <tr key={f.id}>
                  <td><Link to={`/forms/${f.id}`}>{f.name}</Link></td>
                  <td>{f.active ? 'Active' : 'Inactive'}</td>
                  <td>{new Date(f.createdAt).toLocaleDateString()}</td>
                  <td className="text-end">
                    <Link to={`/forms/${f.id}/records`} className="btn btn-sm btn-secondary me-2">
                      <i className="bi bi-list-ul me-1"></i>Records ({f.recordCount})
                    </Link>
                    <Link to={`/forms/${f.id}/submit`} className="btn btn-sm btn-primary"><i className="bi bi-pencil-square me-1"></i>Fill out</Link>
                  </td>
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
