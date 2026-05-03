import { Alert, Badge, Button, Container, Spinner, Table } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getCompany } from './api';
import { listContactsForCompany, deleteContact } from '../contacts/api';
import { listDealsForCompany } from '../deals/api';

export default function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const companyId = Number(id);
  const qc = useQueryClient();

  const company = useQuery({
    queryKey: ['company', companyId],
    queryFn: () => getCompany(companyId),
  });

  const contacts = useQuery({
    queryKey: ['company-contacts', companyId],
    queryFn: () => listContactsForCompany(companyId),
  });

  const deals = useQuery({
    queryKey: ['company-deals', companyId],
    queryFn: () => listDealsForCompany(companyId),
  });

  const removeContact = useMutation({
    mutationFn: (cid: number) => deleteContact(cid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['company-contacts', companyId] });
      qc.invalidateQueries({ queryKey: ['contacts'] });
    },
  });

  if (company.isError) return <Container className="mt-4"><Alert variant="danger">{(company.error as Error).message}</Alert></Container>;
  if (company.isLoading || !company.data) return <Container className="mt-4"><Spinner animation="border" /></Container>;

  const c = company.data;

  return (
    <Container className="mt-4">
      <h1 className="h3 mb-3"><i className="bi bi-building me-2"></i>{c.name}</h1>

      <div className="d-flex justify-content-between align-items-center mb-2">
        <h2 className="h5 mb-0"><i className="bi bi-people me-2"></i>Contacts</h2>
        <Link to={`/companies/${c.id}/contacts/new`} className="btn btn-sm btn-primary"><i className="bi bi-plus-lg me-1"></i>Add contact</Link>
      </div>

      {contacts.isLoading && <Spinner animation="border" size="sm" />}
      {contacts.isError && <Alert variant="danger">{(contacts.error as Error).message}</Alert>}
      {contacts.data && (
        <Table hover responsive>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {contacts.data.content.length === 0 && (
              <tr><td colSpan={3} className="text-center text-muted">No contacts yet.</td></tr>
            )}
            {contacts.data.content.map((ct) => (
              <tr key={ct.id}>
                <td>{ct.firstName} {ct.lastName}</td>
                <td>{ct.email || '—'}</td>
                <td className="text-end">
                  <Link to={`/contacts/${ct.id}/edit`} className="btn btn-sm btn-primary me-2"><i className="bi bi-pencil-square me-1"></i>Edit</Link>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      if (confirm(`Delete ${ct.firstName}?`)) removeContact.mutate(ct.id);
                    }}
                  ><i className="bi bi-trash me-1"></i>Delete</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <div className="d-flex justify-content-between align-items-center mb-2 mt-4">
        <h2 className="h5 mb-0"><i className="bi bi-cash-coin me-2"></i>Deals</h2>
        <Link to="/deals/new" className="btn btn-sm btn-primary"><i className="bi bi-plus-lg me-1"></i>Add deal</Link>
      </div>
      {deals.isLoading && <Spinner animation="border" size="sm" />}
      {deals.isError && <Alert variant="danger">{(deals.error as Error).message}</Alert>}
      {deals.data && (
        <Table hover responsive>
          <thead>
            <tr>
              <th>Name</th>
              <th>Stage</th>
              <th className="text-end">Amount</th>
            </tr>
          </thead>
          <tbody>
            {deals.data.length === 0 && (
              <tr><td colSpan={3} className="text-center text-muted">No deals yet.</td></tr>
            )}
            {deals.data.map((d) => (
              <tr key={d.id}>
                <td><Link to={`/deals/${d.id}`}>{d.name}</Link></td>
                <td><Badge bg="info">{d.dealStageName}</Badge></td>
                <td className="text-end">
                  {d.amount != null
                    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(d.amount)
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Container>
  );
}
