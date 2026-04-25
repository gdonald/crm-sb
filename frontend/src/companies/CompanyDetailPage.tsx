import { Alert, Button, Card, Container, Spinner, Table } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteCompany, getCompany } from './api';
import { listContactsForCompany, deleteContact } from '../contacts/api';

export default function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const companyId = Number(id);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const company = useQuery({
    queryKey: ['company', companyId],
    queryFn: () => getCompany(companyId),
  });

  const contacts = useQuery({
    queryKey: ['company-contacts', companyId],
    queryFn: () => listContactsForCompany(companyId),
  });

  const removeCompany = useMutation({
    mutationFn: () => deleteCompany(companyId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['companies'] });
      navigate('/companies');
    },
  });

  const removeContact = useMutation({
    mutationFn: (cid: number) => deleteContact(cid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['company-contacts', companyId] });
      qc.invalidateQueries({ queryKey: ['contacts'] });
    },
  });

  if (company.isLoading) return <Container className="mt-4"><Spinner animation="border" /></Container>;
  if (company.isError) return <Container className="mt-4"><Alert variant="danger">{(company.error as Error).message}</Alert></Container>;
  if (!company.data) return null;

  const c = company.data;

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-start mb-3">
        <div>
          <h1 className="h3">{c.name}</h1>
          {c.domain && <a href={`https://${c.domain}`} target="_blank" rel="noreferrer">{c.domain}</a>}
        </div>
        <div className="d-flex gap-2">
          <Link to={`/companies/${c.id}/edit`} className="btn btn-primary">Edit</Link>
          <Button
            variant="danger"
            onClick={() => {
              if (confirm(`Delete ${c.name}? This will also delete all of its contacts.`)) removeCompany.mutate();
            }}
            disabled={removeCompany.isPending}
          >
            {removeCompany.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      </div>

      <Card className="mb-4">
        <Card.Body>
          <dl className="row mb-0">
            <dt className="col-sm-3">Industry</dt><dd className="col-sm-9">{c.industry ?? '—'}</dd>
            <dt className="col-sm-3">Size</dt><dd className="col-sm-9">{c.size ?? '—'}</dd>
            <dt className="col-sm-3">Notes</dt><dd className="col-sm-9" style={{ whiteSpace: 'pre-wrap' }}>{c.notes ?? '—'}</dd>
          </dl>
        </Card.Body>
      </Card>

      <div className="d-flex justify-content-between align-items-center mb-2">
        <h2 className="h5 mb-0">Contacts</h2>
        <Link to={`/companies/${c.id}/contacts/new`} className="btn btn-sm btn-primary">+ Add contact</Link>
      </div>

      {contacts.isLoading && <Spinner animation="border" size="sm" />}
      {contacts.isError && <Alert variant="danger">{(contacts.error as Error).message}</Alert>}
      {contacts.data && (
        <Table hover responsive>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Title</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {contacts.data.content.length === 0 && (
              <tr><td colSpan={5} className="text-center text-muted">No contacts yet.</td></tr>
            )}
            {contacts.data.content.map((ct) => (
              <tr key={ct.id}>
                <td>{ct.firstName} {ct.lastName ?? ''}</td>
                <td>{ct.email ?? '—'}</td>
                <td>{ct.phone ?? '—'}</td>
                <td>{ct.title ?? '—'}</td>
                <td className="text-end">
                  <Link to={`/contacts/${ct.id}/edit`} className="btn btn-sm btn-primary me-2">Edit</Link>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      if (confirm(`Delete ${ct.firstName}?`)) removeContact.mutate(ct.id);
                    }}
                  >Delete</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Container>
  );
}
