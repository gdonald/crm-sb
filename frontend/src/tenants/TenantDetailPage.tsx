import { Alert, Button, Card, Container, Spinner } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteTenant, getTenant } from './api';

export default function TenantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const tenantId = Number(id);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const tenant = useQuery({
    queryKey: ['tenant', tenantId],
    queryFn: () => getTenant(tenantId),
  });

  const removeTenant = useMutation({
    mutationFn: () => deleteTenant(tenantId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      navigate('/tenants');
    },
  });

  if (tenant.isError) return <Container className="mt-4"><Alert variant="danger">{(tenant.error as Error).message}</Alert></Container>;
  if (tenant.isLoading || !tenant.data) return <Container className="mt-4"><Spinner animation="border" /></Container>;

  const t = tenant.data;

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-start mb-3">
        <div>
          <h1 className="h3">{t.name}</h1>
        </div>
        <div className="d-flex gap-2">
          <Link to={`/tenants/${t.id}/edit`} className="btn btn-sm btn-primary"><i className="bi bi-pencil-square me-1"></i>Edit</Link>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              if (confirm(`Delete ${t.name}? This will delete all of its users, companies, contacts, and forms.`)) removeTenant.mutate();
            }}
            disabled={removeTenant.isPending}
          >
            <i className="bi bi-trash me-1"></i>
            {removeTenant.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      </div>

      <Card>
        <Card.Body>
          <dl className="row mb-0">
            <dt className="col-sm-3">Name</dt><dd className="col-sm-9">{t.name}</dd>
            <dt className="col-sm-3">Created</dt><dd className="col-sm-9">{t.createdAt}</dd>
            <dt className="col-sm-3">Updated</dt><dd className="col-sm-9">{t.updatedAt}</dd>
          </dl>
        </Card.Body>
      </Card>
    </Container>
  );
}
