import { useEffect } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createContact, getContact, updateContact } from './api';
import { listCompanies } from '../companies/api';

const schema = z.object({
  companyId: z.coerce.number().int().positive('Pick a company'),
  firstName: z.string().min(1, 'First name is required').max(255),
  lastName: z.string().max(255),
  email: z.string().max(255),
});
type ContactInput = z.input<typeof schema>;
type ContactValues = z.output<typeof schema>;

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

  const detail = useQuery({
    queryKey: ['contact', editId],
    queryFn: () => getContact(editId!),
    enabled: editing,
  });

  const companies = useQuery({
    queryKey: ['companies-lookup'],
    queryFn: () => listCompanies('', 0, 200),
  });

  const { register, handleSubmit, reset, control, formState: { errors } } = useForm<ContactInput, unknown, ContactValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      companyId: initialCompanyId ?? 0,
      firstName: '', lastName: '', email: '',
    },
  });
  const companyId = useWatch({ control, name: 'companyId' });

  useEffect(() => {
    if (detail.data) {
      const d = detail.data;
      reset({
        companyId: d.companyId, firstName: d.firstName,
        lastName: d.lastName, email: d.email,
      });
    }
  }, [detail.data, reset]);

  const mutation = useMutation({
    mutationFn: (values: ContactValues) => editing
      ? updateContact(editId!, values)
      : createContact(initialCompanyId!, values),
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
    ? `/companies/${companyId}`
    : `/companies/${initialCompanyId}`;

  return (
    <Container className="mt-4">
      <Row className="justify-content-center">
        <Col md={10} lg={8}>
          <Card>
            <Card.Body>
              <h2 className="mb-3"><i className={`bi ${editing ? 'bi-pencil-square' : 'bi-person-plus'} me-2`}></i>{editing ? 'Edit contact' : 'New contact'}</h2>
              {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
              <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
                {editing && (
                  <Form.Group className="mb-3" controlId="contact-company">
                    <Form.Label>Company</Form.Label>
                    <Form.Select
                      isInvalid={!!errors.companyId}
                      {...register('companyId')}
                    >
                      <option value="">— pick a company —</option>
                      {companies.data?.content.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.companyId?.message}</Form.Control.Feedback>
                  </Form.Group>
                )}
                <Row>
                  <Form.Group as={Col} md={6} className="mb-3" controlId="contact-first-name">
                    <Form.Label>First name</Form.Label>
                    <Form.Control
                      isInvalid={!!errors.firstName}
                      {...register('firstName')}
                    />
                    <Form.Control.Feedback type="invalid">{errors.firstName?.message}</Form.Control.Feedback>
                  </Form.Group>
                  <Form.Group as={Col} md={6} className="mb-3" controlId="contact-last-name">
                    <Form.Label>Last name</Form.Label>
                    <Form.Control
                      isInvalid={!!errors.lastName}
                      {...register('lastName')}
                    />
                    <Form.Control.Feedback type="invalid">{errors.lastName?.message}</Form.Control.Feedback>
                  </Form.Group>
                </Row>
                <Form.Group className="mb-3" controlId="contact-email">
                  <Form.Label>Email</Form.Label>
                  <Form.Control
                    type="email"
                    isInvalid={!!errors.email}
                    {...register('email')}
                  />
                  <Form.Control.Feedback type="invalid">{errors.email?.message}</Form.Control.Feedback>
                </Form.Group>
                <div className="d-flex gap-2">
                  <Button size="sm" type="submit" disabled={mutation.isPending}>
                    <i className="bi bi-check-lg me-1"></i>
                    {mutation.isPending ? 'Saving…' : 'Save'}
                  </Button>
                  <Link to={cancelHref} className="btn btn-sm btn-secondary"><i className="bi bi-x-lg me-1"></i>Cancel</Link>
                </div>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
