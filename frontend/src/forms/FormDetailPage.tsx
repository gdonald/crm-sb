import { Alert, Button, Card, Container, Spinner, Table } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteForm, getForm } from './api';

export default function FormDetailPage() {
  const { id } = useParams<{ id: string }>();
  const formId = Number(id);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const form = useQuery({
    queryKey: ['form', formId],
    queryFn: () => getForm(formId),
  });

  const removeForm = useMutation({
    mutationFn: () => deleteForm(formId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['forms'] });
      navigate('/forms');
    },
  });

  if (form.isError) return <Container className="mt-4"><Alert variant="danger">{(form.error as Error).message}</Alert></Container>;
  if (form.isLoading || !form.data) return <Container className="mt-4"><Spinner animation="border" /></Container>;

  const f = form.data;

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-start mb-3">
        <h1 className="h3"><i className="bi bi-ui-checks me-2"></i>{f.name}</h1>
        <Button
          size="sm"
          variant="danger"
          onClick={() => {
            if (confirm(`Delete ${f.name}? This will remove its fields too.`)) removeForm.mutate();
          }}
          disabled={removeForm.isPending}
        >
          <i className="bi bi-trash me-1"></i>
          {removeForm.isPending ? 'Deleting…' : 'Delete'}
        </Button>
      </div>

      <Card className="mb-4">
        <Card.Body>
          <dl className="row mb-0">
            <dt className="col-sm-3">Status</dt><dd className="col-sm-9">{f.active ? 'Active' : 'Inactive'}</dd>
          </dl>
        </Card.Body>
      </Card>

      <h2 className="h5 mb-2"><i className="bi bi-list-ul me-2"></i>Fields</h2>
      {f.fields.length === 0 ? (
        <p className="text-muted">No fields on this form.</p>
      ) : (
        <Table hover responsive>
          <thead>
            <tr>
              <th>#</th>
              <th>Type</th>
              <th>Name</th>
              <th>Label</th>
              <th>Placeholder</th>
              <th>Help</th>
            </tr>
          </thead>
          <tbody>
            {f.fields.map((fld) => (
              <tr key={fld.id}>
                <td>{fld.position + 1}</td>
                <td>{fld.fieldTypeName}</td>
                <td>{fld.name}</td>
                <td>{fld.label}</td>
                <td>{fld.placeholder || '—'}</td>
                <td style={{ whiteSpace: 'pre-wrap' }}>{fld.help || '—'}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Link to="/forms" className="btn btn-sm btn-link"><i className="bi bi-arrow-left me-1"></i>Back to forms</Link>
    </Container>
  );
}
