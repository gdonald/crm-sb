import { useState } from 'react';
import { Alert, Container, Pagination, Spinner, Table } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getForm, listFormRecords } from './api';

export default function FormRecordsListPage() {
  const { id } = useParams<{ id: string }>();
  const formId = Number(id);
  const [page, setPage] = useState(0);

  const formQuery = useQuery({
    queryKey: ['form', formId],
    queryFn: () => getForm(formId),
  });

  const recordsQuery = useQuery({
    queryKey: ['form-records', formId, { page }],
    queryFn: () => listFormRecords(formId, page),
  });

  if (formQuery.isError) return <Container className="mt-4"><Alert variant="danger">{(formQuery.error as Error).message}</Alert></Container>;
  if (formQuery.isLoading || !formQuery.data) return <Container className="mt-4"><Spinner animation="border" /></Container>;

  const f = formQuery.data;

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-inbox me-2"></i>{f.name} — submissions</h1>
        <Link to={`/forms/${formId}/submit`} className="btn btn-sm btn-primary"><i className="bi bi-plus-lg me-1"></i>New submission</Link>
      </div>

      {recordsQuery.isLoading && <Spinner animation="border" />}
      {recordsQuery.isError && <Alert variant="danger">{(recordsQuery.error as Error).message}</Alert>}

      {recordsQuery.data && (
        <>
          <Table hover responsive>
            <thead>
              <tr>
                <th>#</th>
                <th>Submitted</th>
                <th>By user ID</th>
              </tr>
            </thead>
            <tbody>
              {recordsQuery.data.content.length === 0 && (
                <tr><td colSpan={3} className="text-center text-muted">No submissions yet.</td></tr>
              )}
              {recordsQuery.data.content.map((r) => (
                <tr key={r.id}>
                  <td><Link to={`/forms/${formId}/records/${r.id}`}>{r.id}</Link></td>
                  <td>{new Date(r.createdAt).toLocaleString()}</td>
                  <td>{r.userId}</td>
                </tr>
              ))}
            </tbody>
          </Table>

          {recordsQuery.data.page.totalPages > 1 && (
            <Pagination>
              <Pagination.Prev disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} />
              <Pagination.Item active>{page + 1} / {recordsQuery.data.page.totalPages}</Pagination.Item>
              <Pagination.Next
                disabled={page + 1 >= recordsQuery.data.page.totalPages}
                onClick={() => setPage((p) => p + 1)}
              />
            </Pagination>
          )}
        </>
      )}

      <Link to="/forms" className="btn btn-sm btn-link"><i className="bi bi-arrow-left me-1"></i>Back to forms</Link>
    </Container>
  );
}
