import { useEffect, useState } from 'react';
import { Alert, Button, Card, Container, Form, Spinner } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContact, getContact, updateContact } from './api';
import type { ContactCreateInput } from './api';
import { listCompanies } from '../companies/api';

interface FormState extends ContactCreateInput {
  companyId?: number;
}

interface Props {
  mode: 'create' | 'edit';
}

export default function ContactForm({ mode }: Props) {
  const params = useParams<{ id?: string; companyId?: string }>();
  const editing = mode === 'edit';
  const editId = editing ? Number(params.id) : undefined;
  const initialCompanyId = !editing && params.companyId ? Number(params.companyId) : undefined;
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [form, setForm] = useState<FormState>({
    firstName: '', lastName: '', email: '', phone: '', title: '', notes: '',
    companyId: initialCompanyId,
  });

  const detail = useQuery({
    queryKey: ['contact', editId],
    queryFn: () => getContact(editId!),
    enabled: editing,
  });

  const companies = useQuery({
    queryKey: ['companies-lookup'],
    queryFn: () => listCompanies('', 0, 200),
  });

  useEffect(() => {
    if (detail.data) {
      setForm({
        companyId: detail.data.companyId,
        firstName: detail.data.firstName,
        lastName: detail.data.lastName ?? '',
        email: detail.data.email ?? '',
        phone: detail.data.phone ?? '',
        title: detail.data.title ?? '',
        notes: detail.data.notes ?? '',
      });
    }
  }, [detail.data]);

  const mutation = useMutation({
    mutationFn: () => {
      if (editing) {
        if (!form.companyId) throw new Error('Pick a company');
        return updateContact(editId!, { ...form, companyId: form.companyId });
      }
      if (!initialCompanyId) throw new Error('Missing company id in URL');
      return createContact(initialCompanyId, form);
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['contacts'] });
      qc.invalidateQueries({ queryKey: ['company-contacts', saved.companyId] });
      navigate(`/companies/${saved.companyId}`);
    },
  });

  if (editing && detail.isLoading) return <Container className="mt-4"><Spinner animation="border" /></Container>;
  if (editing && detail.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(detail.error as Error).message}</Alert></Container>;
  }

  const cancelHref = editing
    ? (form.companyId ? `/companies/${form.companyId}` : '/contacts')
    : (initialCompanyId ? `/companies/${initialCompanyId}` : '/companies');

  return (
    <Container style={{ maxWidth: 720 }} className="mt-4">
      <Card>
        <Card.Body>
          <h2 className="mb-3">{editing ? 'Edit contact' : 'New contact'}</h2>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
            {editing && (
              <Form.Group className="mb-3">
                <Form.Label>Company</Form.Label>
                <Form.Select
                  value={form.companyId ?? ''}
                  onChange={(e) => setForm({ ...form, companyId: Number(e.target.value) })}
                  required
                >
                  <option value="">— pick a company —</option>
                  {companies.data?.content.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Form.Select>
              </Form.Group>
            )}
            <div className="row">
              <Form.Group className="mb-3 col-md-6">
                <Form.Label>First name</Form.Label>
                <Form.Control
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  required maxLength={255}
                />
              </Form.Group>
              <Form.Group className="mb-3 col-md-6">
                <Form.Label>Last name</Form.Label>
                <Form.Control
                  value={form.lastName ?? ''}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  maxLength={255}
                />
              </Form.Group>
            </div>
            <Form.Group className="mb-3">
              <Form.Label>Email</Form.Label>
              <Form.Control
                type="email"
                value={form.email ?? ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                maxLength={255}
              />
            </Form.Group>
            <div className="row">
              <Form.Group className="mb-3 col-md-6">
                <Form.Label>Phone</Form.Label>
                <Form.Control
                  value={form.phone ?? ''}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  maxLength={64}
                />
              </Form.Group>
              <Form.Group className="mb-3 col-md-6">
                <Form.Label>Title</Form.Label>
                <Form.Control
                  value={form.title ?? ''}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  maxLength={255}
                />
              </Form.Group>
            </div>
            <Form.Group className="mb-3">
              <Form.Label>Notes</Form.Label>
              <Form.Control
                as="textarea" rows={3}
                value={form.notes ?? ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Form.Group>
            <div className="d-flex gap-2">
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? 'Saving…' : 'Save'}
              </Button>
              <Link to={cancelHref} className="btn btn-secondary">Cancel</Link>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
}
