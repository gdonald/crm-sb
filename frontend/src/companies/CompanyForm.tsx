import { useEffect } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createCompany, getCompany, updateCompany } from './api';

const schema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
});
type CompanyValues = z.infer<typeof schema>;

export default function CompanyForm() {
  const { id } = useParams<{ id: string }>();
  const editing = id !== undefined;
  const editId = editing ? Number(id) : undefined;
  const navigate = useNavigate();
  const qc = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ['company', editId],
    queryFn: () => getCompany(editId!),
    enabled: editing,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CompanyValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '' },
  });

  useEffect(() => {
    if (detailQuery.data) {
      reset({ name: detailQuery.data.name });
    }
  }, [detailQuery.data, reset]);

  const mutation = useMutation({
    mutationFn: (input: CompanyValues) =>
      editing ? updateCompany(editId!, input) : createCompany(input),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['companies'] });
      qc.invalidateQueries({ queryKey: ['company', saved.id] });
      navigate(`/companies/${saved.id}`);
    },
  });

  if (editing && detailQuery.isLoading) return <Container className="mt-4"><Spinner animation="border" /></Container>;
  if (editing && detailQuery.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(detailQuery.error as Error).message}</Alert></Container>;
  }

  return (
    <Container className="mt-4">
      <Row className="justify-content-center">
        <Col md={10} lg={8}>
          <Card>
            <Card.Body>
              <h2 className="mb-3"><i className={`bi ${editing ? 'bi-pencil-square' : 'bi-building-add'} me-2`}></i>{editing ? 'Edit company' : 'New company'}</h2>
              {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
              <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
                <Form.Group className="mb-3" controlId="company-name">
                  <Form.Label>Name</Form.Label>
                  <Form.Control
                    isInvalid={!!errors.name}
                    {...register('name')}
                  />
                  <Form.Control.Feedback type="invalid">{errors.name?.message}</Form.Control.Feedback>
                </Form.Group>
                <div className="d-flex gap-2">
                  <Button size="sm" type="submit" disabled={mutation.isPending}>
                    <i className="bi bi-check-lg me-1"></i>
                    {mutation.isPending ? 'Saving…' : 'Save'}
                  </Button>
                  <Link
                    to={editing ? `/companies/${editId}` : '/companies'}
                    className="btn btn-sm btn-secondary"
                  ><i className="bi bi-x-lg me-1"></i>Cancel</Link>
                </div>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
