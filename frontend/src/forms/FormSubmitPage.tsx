import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { flattenFields, getForm, submitForm } from './api';
import type { FormField, FormGroup, FormGroupRow } from './api';

type CheckboxesMap = Record<string, 0 | 1>;
type FieldValue = string | boolean | CheckboxesMap;
type FieldValues = Record<string, FieldValue>;

const INPUT_TYPE_BY_FIELD_TYPE: Record<string, string> = {
  date: 'date',
  time: 'time',
  datetime: 'datetime-local',
  email: 'email',
  url: 'url',
  color: 'color',
  number: 'number',
};

function defaultValueFor(field: FormField): FieldValue {
  if (field.fieldTypeName === 'checkbox') return false;
  if (field.fieldTypeName === 'checkboxes') {
    const m: CheckboxesMap = {};
    for (const o of field.options) m[String(o.id)] = 0;
    return m;
  }
  return '';
}

function serializeValue(field: FormField, raw: FieldValue): string {
  if (field.fieldTypeName === 'checkbox') return String(Boolean(raw));
  if (field.fieldTypeName === 'checkboxes') {
    return JSON.stringify(raw);
  }
  return raw as string;
}

export default function FormSubmitPage() {
  const { id } = useParams<{ id: string }>();
  const formId = Number(id);

  const formQuery = useQuery({
    queryKey: ['form', formId],
    queryFn: () => getForm(formId),
  });

  const [submitted, setSubmitted] = useState(false);
  const { register, handleSubmit, reset, watch, setValue } = useForm<FieldValues>({ defaultValues: {} });

  useEffect(() => {
    if (formQuery.data) {
      reset(Object.fromEntries(
        flattenFields(formQuery.data).map((f) => [String(f.id), defaultValueFor(f)]),
      ));
    }
  }, [formQuery.data, reset]);

  const mutation = useMutation({
    mutationFn: (values: FieldValues) => submitForm(formId, flattenFields(formQuery.data!).map((f) => ({
      formFieldId: f.id,
      value: serializeValue(f, values[String(f.id)]),
    }))),
    onSuccess: () => setSubmitted(true),
  });

  if (formQuery.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(formQuery.error as Error).message}</Alert></Container>;
  }
  if (formQuery.isLoading || !formQuery.data) {
    return <Container className="mt-4"><Spinner animation="border" /></Container>;
  }

  const f = formQuery.data;
  const allFields = flattenFields(f);

  return (
    <Container style={{ maxWidth: 960 }} className="mt-4">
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

          {!submitted && allFields.length === 0 && (
            <Alert variant="warning">This form has no fields to fill in.</Alert>
          )}

          {!submitted && (
            <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
              {f.groups.map((group) => (
                <SubmitGroup
                  key={group.id}
                  group={group}
                  register={register}
                  watch={watch}
                  setValue={setValue}
                />
              ))}

              <div className="d-flex gap-2">
                <Button size="sm" type="submit" disabled={mutation.isPending || allFields.length === 0}>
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

interface SubmitGroupProps {
  group: FormGroup;
  register: ReturnType<typeof useForm<FieldValues>>['register'];
  watch: ReturnType<typeof useForm<FieldValues>>['watch'];
  setValue: ReturnType<typeof useForm<FieldValues>>['setValue'];
}

function SubmitGroup({ group, register, watch, setValue }: SubmitGroupProps) {
  return (
    <div className="mb-4">
      {group.title && <h6 className="text-muted">{group.title}</h6>}
      {group.title && <hr className="mt-1" />}
      {group.rows.map((row) => (
        <SubmitRow key={row.id} row={row} register={register} watch={watch} setValue={setValue} />
      ))}
    </div>
  );
}

interface SubmitRowProps {
  row: FormGroupRow;
  register: ReturnType<typeof useForm<FieldValues>>['register'];
  watch: ReturnType<typeof useForm<FieldValues>>['watch'];
  setValue: ReturnType<typeof useForm<FieldValues>>['setValue'];
}

function SubmitRow({ row, register, watch, setValue }: SubmitRowProps) {
  if (row.fields.length === 0) return null;
  const colMd = Math.max(1, Math.floor(12 / row.fields.length));
  return (
    <Row>
      {row.fields.map((field) => (
        <Col md={colMd} key={field.id}>
          <Form.Group className="mb-3" controlId={`submit-field-${field.id}`}>
            {renderField(field, register, watch, setValue)}
            {field.help && <Form.Text className="text-muted">{field.help}</Form.Text>}
          </Form.Group>
        </Col>
      ))}
    </Row>
  );
}

function renderField(
  field: FormField,
  register: ReturnType<typeof useForm<FieldValues>>['register'],
  watch: ReturnType<typeof useForm<FieldValues>>['watch'],
  setValue: ReturnType<typeof useForm<FieldValues>>['setValue'],
) {
  const name = String(field.id);

  if (field.fieldTypeName === 'checkbox') {
    return (
      <Form.Check
        type="checkbox"
        label={field.label}
        {...register(name)}
      />
    );
  }

  if (field.fieldTypeName === 'textarea') {
    return (
      <>
        <Form.Label>{field.label}</Form.Label>
        <Form.Control
          as="textarea"
          rows={4}
          placeholder={field.placeholder || undefined}
          {...register(name)}
        />
      </>
    );
  }

  if (field.fieldTypeName === 'select') {
    return (
      <>
        <Form.Label>{field.label}</Form.Label>
        <Form.Select {...register(name)}>
          <option value="">{field.placeholder || 'Select…'}</option>
          {field.options.map((o) => (
            <option key={o.id} value={String(o.id)}>{o.name}</option>
          ))}
        </Form.Select>
      </>
    );
  }

  if (field.fieldTypeName === 'radio') {
    return (
      <>
        <Form.Label>{field.label}</Form.Label>
        {field.options.length === 0 && <p className="text-muted small">No options.</p>}
        {field.options.map((o) => (
          <Form.Check
            key={o.id}
            type="radio"
            id={`submit-field-${field.id}-option-${o.id}`}
            label={o.name}
            value={String(o.id)}
            {...register(name)}
          />
        ))}
      </>
    );
  }

  if (field.fieldTypeName === 'checkboxes') {
    const current = (watch(name) as CheckboxesMap | undefined) ?? {};
    return (
      <>
        <Form.Label>{field.label}</Form.Label>
        {field.options.length === 0 && <p className="text-muted small">No options.</p>}
        {field.options.map((o) => {
          const key = String(o.id);
          const checked = current[key] === 1;
          return (
            <Form.Check
              key={o.id}
              type="checkbox"
              id={`submit-field-${field.id}-option-${o.id}`}
              label={o.name}
              checked={checked}
              onChange={(e) => {
                const next: CheckboxesMap = { ...current, [key]: e.target.checked ? 1 : 0 };
                setValue(name, next, { shouldDirty: true });
              }}
            />
          );
        })}
      </>
    );
  }

  return (
    <>
      <Form.Label>{field.label}</Form.Label>
      <Form.Control
        type={INPUT_TYPE_BY_FIELD_TYPE[field.fieldTypeName] ?? 'text'}
        placeholder={field.placeholder || undefined}
        maxLength={255}
        {...register(name)}
      />
    </>
  );
}
