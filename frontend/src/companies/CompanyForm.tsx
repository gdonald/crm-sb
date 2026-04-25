import { useEffect, useState } from 'react';
import { Alert, Button, Card, Container, Form, Spinner } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createCompany, getCompany, updateCompany } from './api';
import type { CompanyInput } from './api';

export default function CompanyForm() {
  const { id } = useParams<{ id: string }>();
  const editing = id !== undefined;
  const editId = editing ? Number(id) : undefined;
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [form, setForm] = useState<CompanyInput>({ name: '', domain: '', industry: '', size: '', notes: '' });

  const detailQuery = useQuery({
    queryKey: ['company', editId],
    queryFn: () => getCompany(editId!),
    enabled: editing,
  });

  useEffect(() => {
    if (detailQuery.data) {
      setForm({
        name: detailQuery.data.name,
        domain: detailQuery.data.domain ?? '',
        industry: detailQuery.data.industry ?? '',
        size: detailQuery.data.size ?? '',
        notes: detailQuery.data.notes ?? '',
      });
    }
  }, [detailQuery.data]);

  const mutation = useMutation({
    mutationFn: (input: CompanyInput) =>
      editing ? updateCompany(editId!, input) : createCompany(input),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['companies'] });
      qc.invalidateQueries({ queryKey: ['company', saved.id] });
      navigate(`/companies/${saved.id}`);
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
          <h2 className="mb-3">{editing ? 'Edit company' : 'New company'}</h2>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Form onSubmit={onSubmit}>
            <Form.Group className="mb-3">
              <Form.Label>Name</Form.Label>
              <Form.Control
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required maxLength={255}
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>Domain</Form.Label>
              <Form.Control
                value={form.domain ?? ''}
                onChange={(e) => setForm({ ...form, domain: e.target.value })}
                placeholder="example.com"
                maxLength={255}
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>Industry</Form.Label>
              <Form.Control
                value={form.industry ?? ''}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                maxLength={255}
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>Size</Form.Label>
              <Form.Control
                value={form.size ?? ''}
                onChange={(e) => setForm({ ...form, size: e.target.value })}
                placeholder="e.g. 50-200"
                maxLength={64}
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>Notes</Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                value={form.notes ?? ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Form.Group>
            <div className="d-flex gap-2">
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? 'Saving…' : 'Save'}
              </Button>
              <Link
                to={editing ? `/companies/${editId}` : '/companies'}
                className="btn btn-secondary"
              >Cancel</Link>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
}
