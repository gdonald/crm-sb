import { useEffect, useState } from 'react';
import { Alert, Button, Card, Container, Form, Spinner } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createTenant, getTenant, updateTenant } from './api';

export default function TenantForm() {
  const { id } = useParams<{ id: string }>();
  const editing = id !== undefined;
  const editId = editing ? Number(id) : undefined;
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [form, setForm] = useState({ name: '' });

  const detailQuery = useQuery({
    queryKey: ['tenant', editId],
    queryFn: () => getTenant(editId!),
    enabled: editing,
  });

  useEffect(() => {
    if (detailQuery.data) {
      setForm({ name: detailQuery.data.name });
    }
  }, [detailQuery.data]);

  const mutation = useMutation({
    mutationFn: (input: typeof form) =>
      editing ? updateTenant(editId!, input) : createTenant(input),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      qc.invalidateQueries({ queryKey: ['tenant', saved.id] });
      navigate(`/tenants/${saved.id}`);
    },
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    mutation.mutate(form);
  }

  if (editing && detailQuery.isLoading) return <Container className="mt-4"><Spinner animation="border" /></Container>;
  if (editing && detailQuery.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(detailQuery.error as Error).message}</Alert></Container>;
  }

  return (
    <Container style={{ maxWidth: 720 }} className="mt-4">
      <Card>
        <Card.Body>
          <h2 className="mb-3">{editing ? 'Edit tenant' : 'New tenant'}</h2>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Form onSubmit={onSubmit}>
            <Form.Group className="mb-3" controlId="tenant-name">
              <Form.Label>Name</Form.Label>
              <Form.Control
                value={form.name}
                onChange={(e) => setForm({ name: e.target.value })}
                required maxLength={255}
              />
            </Form.Group>
            <div className="d-flex gap-2">
              <Button size="sm" type="submit" disabled={mutation.isPending}>
                <i className="bi bi-check-lg me-1"></i>
                {mutation.isPending ? 'Saving…' : 'Save'}
              </Button>
              <Link
                to={editing ? `/tenants/${editId}` : '/tenants'}
                className="btn btn-sm btn-secondary"
              ><i className="bi bi-x-lg me-1"></i>Cancel</Link>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
}
