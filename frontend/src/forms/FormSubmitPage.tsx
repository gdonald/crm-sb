import { useEffect, useState } from 'react';
import { Alert, Button, Card, Container, Form, Spinner } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { getForm, submitForm } from './api';

type FieldValues = Record<string, string | boolean>;

const INPUT_TYPE_BY_FIELD_TYPE: Record<string, string> = {
  date: 'date',
  time: 'time',
  datetime: 'datetime-local',
  email: 'email',
  url: 'url',
  color: 'color',
};

export default function FormSubmitPage() {
  const { id } = useParams<{ id: string }>();
  const formId = Number(id);

  const formQuery = useQuery({
    queryKey: ['form', formId],
    queryFn: () => getForm(formId),
  });

  const [submitted, setSubmitted] = useState(false);
  const { register, handleSubmit, reset } = useForm<FieldValues>({ defaultValues: {} });

  useEffect(() => {
    if (formQuery.data) {
      reset(Object.fromEntries(formQuery.data.fields.map((f) => [
        String(f.id),
        f.fieldTypeName === 'checkbox' ? false : '',
      ])));
    }
  }, [formQuery.data, reset]);

  const mutation = useMutation({
    mutationFn: (values: FieldValues) => submitForm(formId, formQuery.data!.fields.map((f) => {
      const raw = values[String(f.id)];
      return {
        formFieldId: f.id,
        value: typeof raw === 'boolean' ? String(raw) : raw,
      };
    })),
    onSuccess: () => setSubmitted(true),
  });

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
          <h2 className="mb-3"><i className="bi bi-pencil-square me-2"></i>{f.name}</h2>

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
            <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
              {f.fields.map((field) => (
                <Form.Group key={field.id} className="mb-3" controlId={`submit-field-${field.id}`}>
                  {field.fieldTypeName === 'checkbox' ? (
                    <Form.Check
                      type="checkbox"
                      label={field.label}
                      {...register(String(field.id))}
                    />
                  ) : (
                    <>
                      <Form.Label>{field.label}</Form.Label>
                      <Form.Control
                        type={INPUT_TYPE_BY_FIELD_TYPE[field.fieldTypeName] ?? 'text'}
                        placeholder={field.placeholder || undefined}
                        maxLength={255}
                        {...register(String(field.id))}
                      />
                    </>
                  )}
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
