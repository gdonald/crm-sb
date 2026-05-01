import { useState } from 'react';
import { Alert, Badge, Button, Card, Container, Form, Modal, Spinner, Table } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteForm, flattenFields, getForm, updateForm } from './api';

export default function FormDetailPage() {
  const { id } = useParams<{ id: string }>();
  const formId = Number(id);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const form = useQuery({
    queryKey: ['form', formId],
    queryFn: () => getForm(formId),
  });

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);

  function closeDeleteModal() {
    setConfirmDelete(false);
    setDeleteAcknowledged(false);
  }

  const removeForm = useMutation({
    mutationFn: () => deleteForm(formId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['forms'] });
      closeDeleteModal();
      navigate('/forms');
    },
  });

  const [confirmToggle, setConfirmToggle] = useState(false);

  const toggleActive = useMutation({
    mutationFn: (next: boolean) => updateForm(formId, { active: next }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['form', formId] });
      qc.invalidateQueries({ queryKey: ['forms'] });
      setConfirmToggle(false);
    },
  });

  if (form.isError) return <Container className="mt-4"><Alert variant="danger">{(form.error as Error).message}</Alert></Container>;
  if (form.isLoading || !form.data) return <Container className="mt-4"><Spinner animation="border" /></Container>;

  const f = form.data;
  const allFields = flattenFields(f);

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0">
          <i className="bi bi-ui-checks me-2"></i>{f.name}
        </h1>
        <div className="d-flex gap-2 align-items-center">
          <Badge bg={f.active ? 'success' : 'secondary'}>
            {f.active ? 'Active' : 'Inactive'}
          </Badge>
          <Button
            size="sm"
            variant={f.active ? 'warning' : 'success'}
            disabled={toggleActive.isPending}
            onClick={() => setConfirmToggle(true)}
          >
            <i className={`bi ${f.active ? 'bi-pause-circle' : 'bi-play-circle'} me-1`}></i>
            {f.active ? 'Deactivate' : 'Activate'}
          </Button>
          {!f.active && (
            <Link to={`/forms/${f.id}/edit`} className="btn btn-sm btn-primary">
              <i className="bi bi-pencil-square me-1"></i>Edit
            </Link>
          )}
          <Button
            size="sm"
            variant="danger"
            onClick={() => setConfirmDelete(true)}
            disabled={removeForm.isPending}
          >
            <i className="bi bi-trash me-1"></i>
            {removeForm.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      </div>

      {toggleActive.isError && (
        <Alert variant="danger">{(toggleActive.error as Error).message}</Alert>
      )}

      <Card className="mb-4">
        <Card.Body>
          {f.active
            ? <p className="mb-0 text-muted small">This form is active. Deactivate it to edit its fields.</p>
            : <p className="mb-0 text-muted small">This form is not yet active. Activate it once your fields are ready.</p>}
        </Card.Body>
      </Card>

      <h2 className="h5 mb-2"><i className="bi bi-list-ul me-2"></i>Fields</h2>
      {allFields.length === 0 ? (
        <p className="text-muted">No fields on this form.</p>
      ) : (
        <Table hover responsive>
          <thead>
            <tr>
              <th>#</th>
              <th>Group</th>
              <th>Row</th>
              <th>Type</th>
              <th>Name</th>
              <th>Label</th>
              <th>Options</th>
              <th>Placeholder</th>
              <th>Help</th>
            </tr>
          </thead>
          <tbody>
            {f.groups.flatMap((g) => g.rows.flatMap((r) => r.fields.map((fld) => ({ g, r, fld })))).map((entry, idx) => (
              <tr key={entry.fld.id}>
                <td>{idx + 1}</td>
                <td>{entry.g.title || `Group ${entry.g.position + 1}`}</td>
                <td>{entry.r.position + 1}</td>
                <td>{entry.fld.fieldTypeName}</td>
                <td>{entry.fld.name}</td>
                <td>{entry.fld.label}</td>
                <td>{entry.fld.options.length > 0 ? entry.fld.options.map((o) => o.name).join(', ') : '—'}</td>
                <td>{entry.fld.placeholder || '—'}</td>
                <td style={{ whiteSpace: 'pre-wrap' }}>{entry.fld.help || '—'}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Link to="/forms" className="btn btn-sm btn-link"><i className="bi bi-arrow-left me-1"></i>Back to forms</Link>

      <Modal show={confirmToggle} onHide={() => setConfirmToggle(false)}>
        <Modal.Header closeButton>
          <Modal.Title>
            <i className={`bi ${f.active ? 'bi-pause-circle' : 'bi-play-circle'} me-2`}></i>
            {f.active ? 'Deactivate form' : 'Activate form'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {f.active
            ? <p className="mb-0">Deactivate <strong>{f.name}</strong>? It will be editable again, but submissions will be disabled.</p>
            : <p className="mb-0">Activate <strong>{f.name}</strong>? Its fields will be locked from editing.</p>}
        </Modal.Body>
        <Modal.Footer>
          <Button size="sm" variant="secondary" onClick={() => setConfirmToggle(false)} disabled={toggleActive.isPending}>
            <i className="bi bi-x-lg me-1"></i>Cancel
          </Button>
          <Button
            size="sm"
            variant={f.active ? 'warning' : 'success'}
            onClick={() => toggleActive.mutate(!f.active)}
            disabled={toggleActive.isPending}
          >
            <i className={`bi ${f.active ? 'bi-pause-circle' : 'bi-play-circle'} me-1`}></i>
            {toggleActive.isPending ? 'Saving…' : (f.active ? 'Deactivate' : 'Activate')}
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={confirmDelete} onHide={closeDeleteModal}>
        <Modal.Header closeButton>
          <Modal.Title>
            <i className="bi bi-trash me-2"></i>Delete form
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {removeForm.isError && <Alert variant="danger">{(removeForm.error as Error).message}</Alert>}
          <p>Delete <strong>{f.name}</strong>? This will remove its fields and any submitted records. This cannot be undone.</p>
          <Form.Check
            type="checkbox"
            id="confirm-delete-ack"
            label="I understand this is permanent."
            checked={deleteAcknowledged}
            onChange={(e) => setDeleteAcknowledged(e.target.checked)}
            disabled={removeForm.isPending}
          />
        </Modal.Body>
        <Modal.Footer>
          <Button size="sm" variant="secondary" onClick={closeDeleteModal} disabled={removeForm.isPending}>
            <i className="bi bi-x-lg me-1"></i>Cancel
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => removeForm.mutate()}
            disabled={removeForm.isPending || !deleteAcknowledged}
          >
            <i className="bi bi-trash me-1"></i>
            {removeForm.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
}
