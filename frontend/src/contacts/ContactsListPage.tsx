import { useMemo, useState } from 'react';
import { Alert, Button, Container, Form, Pagination, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteContact, listContacts } from './api';
import { listCompanies } from '../companies/api';

export default function ContactsListPage() {
  const [q, setQ] = useState('');
  const [pendingQ, setPendingQ] = useState('');
  const [companyId, setCompanyId] = useState<number | undefined>();
  const [page, setPage] = useState(0);
  const qc = useQueryClient();

  const contacts = useQuery({
    queryKey: ['contacts', { q, companyId, page }],
    queryFn: () => listContacts({ q, companyId, page }),
  });

  const companies = useQuery({
    queryKey: ['companies-lookup'],
    queryFn: () => listCompanies('', 0, 200),
  });

  const companyName = useMemo(() => {
    const map = new Map<number, string>();
    companies.data?.content.forEach((c) => map.set(c.id, c.name));
    return (id: number) => map.get(id) ?? `#${id}`;
  }, [companies.data]);

  const remove = useMutation({
    mutationFn: deleteContact,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contacts'] }),
  });

  return (
    <Container className="mt-4">
      <h1 className="h3 mb-3"><i className="bi bi-people me-2"></i>Contacts</h1>

      <Form className="mb-3 d-flex gap-2 flex-wrap" onSubmit={(e) => { e.preventDefault(); setPage(0); setQ(pendingQ); }}>
        <Form.Control
          style={{ maxWidth: 320 }}
          placeholder="Search by name or email…"
          value={pendingQ}
          onChange={(e) => setPendingQ(e.target.value)}
        />
        <Form.Select
          style={{ maxWidth: 280 }}
          value={companyId ?? ''}
          onChange={(e) => { setPage(0); setCompanyId(e.target.value ? Number(e.target.value) : undefined); }}
        >
          <option value="">All companies</option>
          {companies.data?.content.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Form.Select>
        <Button size="sm" type="submit" variant="secondary" className="text-nowrap"><i className="bi bi-search me-1"></i>Search</Button>
      </Form>

      {contacts.isLoading && <Spinner animation="border" />}
      {contacts.isError && <Alert variant="danger">{(contacts.error as Error).message}</Alert>}

      {contacts.data && (
        <>
          <Table hover responsive>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Company</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {contacts.data.content.length === 0 && (
                <tr><td colSpan={4} className="text-center text-muted">No contacts.</td></tr>
              )}
              {contacts.data.content.map((c) => (
                <tr key={c.id}>
                  <td>{c.firstName} {c.lastName}</td>
                  <td>{c.email || '—'}</td>
                  <td><Link to={`/companies/${c.companyId}`}>{companyName(c.companyId)}</Link></td>
                  <td className="text-end">
                    <Link to={`/contacts/${c.id}/edit`} className="btn btn-sm btn-primary me-2"><i className="bi bi-pencil-square me-1"></i>Edit</Link>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => { if (confirm(`Delete ${c.firstName}?`)) remove.mutate(c.id); }}
                    ><i className="bi bi-trash me-1"></i>Delete</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>

          {contacts.data.page.totalPages > 1 && (
            <Pagination>
              <Pagination.Prev disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} />
              <Pagination.Item active>{page + 1} / {contacts.data.page.totalPages}</Pagination.Item>
              <Pagination.Next
                disabled={page + 1 >= contacts.data.page.totalPages}
                onClick={() => setPage((p) => p + 1)}
              />
            </Pagination>
          )}
        </>
      )}
    </Container>
  );
}
