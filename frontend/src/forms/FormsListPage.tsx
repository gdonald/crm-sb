import { useState } from 'react';
import { Alert, Button, Container, Form, Modal, Pagination, Spinner, Table } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createForm, listForms } from './api';

const newFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(255),
});
type NewFormValues = z.infer<typeof newFormSchema>;

export default function FormsListPage() {
  const [page, setPage] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ['forms', { page }],
    queryFn: () => listForms(page),
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<NewFormValues>({
    resolver: zodResolver(newFormSchema),
    defaultValues: { name: '' },
  });

  const create = useMutation({
    mutationFn: (values: NewFormValues) => createForm({ name: values.name.trim() }),
    onSuccess: (form) => {
      qc.invalidateQueries({ queryKey: ['forms'] });
      setShowModal(false);
      reset();
      navigate(`/forms/${form.id}/edit`);
    },
  });

  function openModal() {
    create.reset();
    reset({ name: '' });
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    create.reset();
    reset();
  }

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-ui-checks me-2"></i>Forms</h1>
        <Button size="sm" variant="primary" onClick={openModal}>
          <i className="bi bi-plus-lg me-1"></i>New form
        </Button>
      </div>

      {query.isLoading && <Spinner animation="border" />}
      {query.isError && <Alert variant="danger">{(query.error as Error).message}</Alert>}

      {query.data && (
        <>
          <Table hover responsive>
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {query.data.content.length === 0 && (
                <tr><td colSpan={4} className="text-center text-muted">No forms yet.</td></tr>
              )}
              {query.data.content.map((f) => (
                <tr key={f.id}>
                  <td><Link to={`/forms/${f.id}`}>{f.name}</Link></td>
                  <td>{f.active ? 'Active' : 'Inactive'}</td>
                  <td>{new Date(f.createdAt).toLocaleDateString()}</td>
                  <td className="text-end">
                    <Link to={`/forms/${f.id}/records`} className="btn btn-sm btn-secondary me-2">
                      <i className="bi bi-list-ul me-1"></i>Records ({f.recordCount})
                    </Link>
                    <Link to={`/forms/${f.id}/submit`} className="btn btn-sm btn-primary"><i className="bi bi-pencil-square me-1"></i>Fill out</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>

          {query.data.page.totalPages > 1 && (
            <Pagination>
              <Pagination.Prev disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} />
              <Pagination.Item active>{page + 1} / {query.data.page.totalPages}</Pagination.Item>
              <Pagination.Next
                disabled={page + 1 >= query.data.page.totalPages}
                onClick={() => setPage((p) => p + 1)}
              />
            </Pagination>
          )}
        </>
      )}

      <Modal show={showModal} onHide={closeModal}>
        <Form onSubmit={handleSubmit((v) => create.mutate(v))} noValidate>
          <Modal.Header closeButton>
            <Modal.Title><i className="bi bi-plus-square me-2"></i>New form</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {create.isError && <Alert variant="danger">{(create.error as Error).message}</Alert>}
            <Form.Group controlId="new-form-name">
              <Form.Label>Name</Form.Label>
              <Form.Control
                autoFocus
                isInvalid={!!errors.name}
                {...register('name')}
              />
              <Form.Control.Feedback type="invalid">{errors.name?.message}</Form.Control.Feedback>
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button size="sm" variant="secondary" onClick={closeModal}>
              <i className="bi bi-x-lg me-1"></i>Cancel
            </Button>
            <Button size="sm" type="submit" disabled={create.isPending}>
              <i className="bi bi-check-lg me-1"></i>
              {create.isPending ? 'Creating…' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </Container>
  );
}
