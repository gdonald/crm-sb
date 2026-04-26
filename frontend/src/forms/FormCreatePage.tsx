import { useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createForm, listFieldTypes } from './api';
import type { FieldInput } from './api';

interface FieldRow {
  fieldTypeId: number | '';
  name: string;
  label: string;
  placeholder: string;
  help: string;
}

function emptyRow(defaultTypeId: number | ''): FieldRow {
  return { fieldTypeId: defaultTypeId, name: '', label: '', placeholder: '', help: '' };
}

export default function FormCreatePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const fieldTypesQuery = useQuery({ queryKey: ['field-types'], queryFn: listFieldTypes });
  const defaultTypeId = fieldTypesQuery.data?.[0]?.id ?? '';

  const [name, setName] = useState('');
  const [fields, setFields] = useState<FieldRow[]>([]);

  function updateField(index: number, patch: Partial<FieldRow>) {
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  function removeField(index: number) {
    setFields((prev) => prev.filter((_, i) => i !== index));
  }

  function addField() {
    setFields((prev) => [...prev, emptyRow(defaultTypeId)]);
  }

  const mutation = useMutation({
    mutationFn: () => {
      const fieldInputs: FieldInput[] = fields.map((f) => ({
        fieldTypeId: Number(f.fieldTypeId),
        name: f.name,
        label: f.label,
        placeholder: f.placeholder || undefined,
        help: f.help || undefined,
      }));
      return createForm({ name, fields: fieldInputs });
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['forms'] });
      navigate(`/forms/${saved.id}`);
    },
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    mutation.mutate();
  }

  if (fieldTypesQuery.isLoading) return <Container className="mt-4"><Spinner animation="border" /></Container>;
  if (fieldTypesQuery.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(fieldTypesQuery.error as Error).message}</Alert></Container>;
  }

  return (
    <Container style={{ maxWidth: 720 }} className="mt-4">
      <Card>
        <Card.Body>
          <h2 className="mb-3">New form</h2>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Form onSubmit={onSubmit}>
            <Form.Group className="mb-3" controlId="form-name">
              <Form.Label>Name</Form.Label>
              <Form.Control
                value={name}
                onChange={(e) => setName(e.target.value)}
                required maxLength={255}
              />
            </Form.Group>

            <h5 className="mt-4 mb-2">Fields</h5>
            {fields.length === 0 && (
              <p className="text-muted">No fields yet.</p>
            )}

            {fields.map((field, i) => (
              <Card key={i} className="mb-3">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <strong>Field {i + 1}</strong>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => removeField(i)}
                      aria-label={`Remove field ${i + 1}`}
                    ><i className="bi bi-trash me-1"></i>Remove</Button>
                  </div>
                  <Row>
                    <Col md={6}>
                      <Form.Group className="mb-2" controlId={`field-${i}-type`}>
                        <Form.Label>Type</Form.Label>
                        <Form.Select
                          value={field.fieldTypeId}
                          onChange={(e) => updateField(i, { fieldTypeId: Number(e.target.value) })}
                          required
                        >
                          {fieldTypesQuery.data!.map((t) => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group className="mb-2" controlId={`field-${i}-name`}>
                        <Form.Label>Name</Form.Label>
                        <Form.Control
                          value={field.name}
                          onChange={(e) => updateField(i, { name: e.target.value })}
                          required maxLength={255}
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                  <Form.Group className="mb-2" controlId={`field-${i}-label`}>
                    <Form.Label>Label</Form.Label>
                    <Form.Control
                      value={field.label}
                      onChange={(e) => updateField(i, { label: e.target.value })}
                      required maxLength={255}
                    />
                  </Form.Group>
                  <Form.Group className="mb-2" controlId={`field-${i}-placeholder`}>
                    <Form.Label>Placeholder</Form.Label>
                    <Form.Control
                      value={field.placeholder}
                      onChange={(e) => updateField(i, { placeholder: e.target.value })}
                      maxLength={255}
                    />
                  </Form.Group>
                  <Form.Group controlId={`field-${i}-help`}>
                    <Form.Label>Help text</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={2}
                      value={field.help}
                      onChange={(e) => updateField(i, { help: e.target.value })}
                    />
                  </Form.Group>
                </Card.Body>
              </Card>
            ))}

            <Button size="sm" variant="secondary" type="button" className="mb-3" onClick={addField}>
              <i className="bi bi-plus-lg me-1"></i>Add field
            </Button>

            <div className="d-flex gap-2">
              <Button size="sm" type="submit" disabled={mutation.isPending}>
                <i className="bi bi-check-lg me-1"></i>
                {mutation.isPending ? 'Saving…' : 'Save'}
              </Button>
              <Link to="/forms" className="btn btn-sm btn-secondary"><i className="bi bi-x-lg me-1"></i>Cancel</Link>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
}
