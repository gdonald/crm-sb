import { useState } from 'react';
import { Alert, Button, Card, Container, Form, Spinner } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { getForm, submitForm } from './api';

export default function FormSubmitPage() {
  const { id } = useParams<{ id: string }>();
  const formId = Number(id);

  const formQuery = useQuery({
    queryKey: ['form', formId],
    queryFn: () => getForm(formId),
  });

  const [values, setValues] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const mutation = useMutation({
    mutationFn: () => submitForm(formId, formQuery.data!.fields.map((f) => ({
      formFieldId: f.id,
      value: values[f.id] ?? '',
    }))),
    onSuccess: () => setSubmitted(true),
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    mutation.mutate();
  }

  if (formQuery.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(formQuery.error as Error).message}</Alert></Container>;
  }
  if (formQuery.isLoading || !formQuery.data) {
    return <Container className="mt-4"><Spinner animation="border" /></Container>;
  }

  const f = formQuery.data;

  return (
    <Container style={{ maxWidth: 720 }} className="mt-4">
      <Card>
        <Card.Body>
          <h2 className="mb-3">{f.name}</h2>

          {submitted && (
            <Alert variant="success">
              Submission saved. <Link to="/forms">Back to forms</Link>
            </Alert>
          )}

          {!submitted && mutation.isError && (
            <Alert variant="danger">{(mutation.error as Error).message}</Alert>
          )}

          {!submitted && f.fields.length === 0 && (
            <Alert variant="warning">This form has no fields to fill in.</Alert>
          )}

          {!submitted && (
            <Form onSubmit={onSubmit}>
              {f.fields.map((field) => (
                <Form.Group key={field.id} className="mb-3" controlId={`submit-field-${field.id}`}>
                  <Form.Label>{field.label}</Form.Label>
                  <Form.Control
                    value={values[field.id] ?? ''}
                    placeholder={field.placeholder || undefined}
                    onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                    maxLength={255}
                  />
                  {field.help && <Form.Text className="text-muted">{field.help}</Form.Text>}
                </Form.Group>
              ))}

              <div className="d-flex gap-2">
                <Button size="sm" type="submit" disabled={mutation.isPending || f.fields.length === 0}>
                  <i className="bi bi-send me-1"></i>
                  {mutation.isPending ? 'Submitting…' : 'Submit'}
                </Button>
                <Link to="/forms" className="btn btn-sm btn-secondary"><i className="bi bi-x-lg me-1"></i>Cancel</Link>
              </div>
            </Form>
          )}
        </Card.Body>
      </Card>
    </Container>
  );
}
