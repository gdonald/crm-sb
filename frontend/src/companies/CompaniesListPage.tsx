import { useState } from 'react';
import { Alert, Button, Container, Form, Pagination, Spinner, Table } from 'react-bootstrap';

import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteCompany, listCompanies } from './api';

export default function CompaniesListPage() {
  const [q, setQ] = useState('');
  const [pendingQ, setPendingQ] = useState('');
  const [page, setPage] = useState(0);
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ['companies', { q, page }],
    queryFn: () => listCompanies(q, page),
  });

  const remove = useMutation({
    mutationFn: deleteCompany,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['companies'] }),
  });

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-buildings me-2"></i>Companies</h1>
        <Link to="/companies/new" className="btn btn-sm btn-primary"><i className="bi bi-plus-lg me-1"></i>New company</Link>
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
                <th></th>
              </tr>
            </thead>
            <tbody>
              {query.data.content.length === 0 && (
                <tr><td colSpan={2} className="text-center text-muted">No companies yet.</td></tr>
              )}
              {query.data.content.map((c) => (
                <tr key={c.id}>
                  <td><Link to={`/companies/${c.id}`}>{c.name}</Link></td>
                  <td className="text-end">
                    <Link to={`/companies/${c.id}/edit`} className="btn btn-sm btn-primary me-2"><i className="bi bi-pencil-square me-1"></i>Edit</Link>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => { if (confirm(`Delete ${c.name}? This will also delete all of its contacts.`)) remove.mutate(c.id); }}
                    ><i className="bi bi-trash me-1"></i>Delete</Button>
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
