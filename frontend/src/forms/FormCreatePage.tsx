import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createForm, listFieldTypes } from './api';
import type { FieldInput } from './api';

const fieldRow = z.object({
  fieldTypeId: z.coerce.number().int().positive('Pick a type'),
  name: z.string().min(1, 'Name is required').max(255),
  label: z.string().min(1, 'Label is required').max(255),
  placeholder: z.string().max(255),
  help: z.string(),
});

const schema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  fields: z.array(fieldRow),
});
type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

export default function FormCreatePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const fieldTypesQuery = useQuery({ queryKey: ['field-types'], queryFn: listFieldTypes });
  const defaultTypeId = fieldTypesQuery.data?.[0]?.id ?? 0;

  const { register, handleSubmit, control, formState: { errors } } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', fields: [] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'fields' });

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const fieldInputs: FieldInput[] = values.fields.map((f) => ({
        fieldTypeId: f.fieldTypeId,
        name: f.name,
        label: f.label,
        placeholder: f.placeholder || undefined,
        help: f.help || undefined,
      }));
      return createForm({ name: values.name, fields: fieldInputs });
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['forms'] });
      navigate(`/forms/${saved.id}`);
    },
  });

  if (fieldTypesQuery.isLoading) return <Container className="mt-4"><Spinner animation="border" /></Container>;
  if (fieldTypesQuery.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(fieldTypesQuery.error as Error).message}</Alert></Container>;
  }

  return (
    <Container style={{ maxWidth: 720 }} className="mt-4">
      <Card>
        <Card.Body>
          <h2 className="mb-3"><i className="bi bi-plus-square me-2"></i>New form</h2>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
            <Form.Group className="mb-3" controlId="form-name">
              <Form.Label>Name</Form.Label>
              <Form.Control
                isInvalid={!!errors.name}
                {...register('name')}
              />
              <Form.Control.Feedback type="invalid">{errors.name?.message}</Form.Control.Feedback>
            </Form.Group>

            <h5 className="mt-4 mb-2"><i className="bi bi-list-ul me-2"></i>Fields</h5>
            {fields.length === 0 && (
              <p className="text-muted">No fields yet.</p>
            )}

            {fields.map((field, i) => {
              const rowErrors = errors.fields?.[i];
              return (
                <Card key={field.id} className="mb-3">
                  <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <strong>Field {i + 1}</strong>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => remove(i)}
                        aria-label={`Remove field ${i + 1}`}
                      ><i className="bi bi-trash me-1"></i>Remove</Button>
                    </div>
                    <Row>
                      <Col md={6}>
                        <Form.Group className="mb-2" controlId={`field-${i}-type`}>
                          <Form.Label>Type</Form.Label>
                          <Form.Select
                            isInvalid={!!rowErrors?.fieldTypeId}
                            {...register(`fields.${i}.fieldTypeId`)}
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
                            isInvalid={!!rowErrors?.name}
                            {...register(`fields.${i}.name`)}
                          />
                          <Form.Control.Feedback type="invalid">{rowErrors?.name?.message}</Form.Control.Feedback>
                        </Form.Group>
                      </Col>
                    </Row>
                    <Form.Group className="mb-2" controlId={`field-${i}-label`}>
                      <Form.Label>Label</Form.Label>
                      <Form.Control
                        isInvalid={!!rowErrors?.label}
                        {...register(`fields.${i}.label`)}
                      />
                      <Form.Control.Feedback type="invalid">{rowErrors?.label?.message}</Form.Control.Feedback>
                    </Form.Group>
                    <Form.Group className="mb-2" controlId={`field-${i}-placeholder`}>
                      <Form.Label>Placeholder</Form.Label>
                      <Form.Control
                        {...register(`fields.${i}.placeholder`)}
                      />
                    </Form.Group>
                    <Form.Group controlId={`field-${i}-help`}>
                      <Form.Label>Help text</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={2}
                        {...register(`fields.${i}.help`)}
                      />
                    </Form.Group>
                  </Card.Body>
                </Card>
              );
            })}

            <Button
              size="sm"
              variant="secondary"
              type="button"
              className="mb-3"
              onClick={() => append({
                fieldTypeId: defaultTypeId,
                name: '', label: '', placeholder: '', help: '',
              })}
            >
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
