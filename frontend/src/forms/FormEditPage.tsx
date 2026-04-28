import { useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row, Spinner } from 'react-bootstrap';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addField, addFieldOption, deleteField, deleteFieldOption,
  getForm, listFieldTypes, reorderFields, reorderFieldOptions,
  updateField, updateFieldOption, updateForm,
} from './api';
import type { CrmForm, FieldType, FormField, FormFieldOption } from './api';

const OPTION_TYPE_NAMES = new Set(['select', 'radio', 'checkboxes']);

const PREVIEW_INPUT_TYPE: Record<string, string> = {
  date: 'date',
  time: 'time',
  datetime: 'datetime-local',
  email: 'email',
  url: 'url',
  color: 'color',
  number: 'number',
};

export default function FormEditPage() {
  const { id } = useParams<{ id: string }>();
  const formId = Number(id);
  const qc = useQueryClient();

  const formQuery = useQuery({ queryKey: ['form', formId], queryFn: () => getForm(formId) });
  const typesQuery = useQuery({ queryKey: ['field-types'], queryFn: listFieldTypes });

  if (formQuery.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(formQuery.error as Error).message}</Alert></Container>;
  }
  if (typesQuery.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(typesQuery.error as Error).message}</Alert></Container>;
  }
  if (formQuery.isLoading || typesQuery.isLoading || !formQuery.data || !typesQuery.data) {
    return <Container className="mt-4"><Spinner animation="border" /></Container>;
  }

  if (formQuery.data.active) {
    return <Navigate to={`/forms/${formId}`} replace />;
  }

  return (
    <Editor form={formQuery.data} fieldTypes={typesQuery.data} qc={qc} />
  );
}

interface EditorProps {
  form: CrmForm;
  fieldTypes: FieldType[];
  qc: ReturnType<typeof useQueryClient>;
}

function Editor({ form, fieldTypes, qc }: EditorProps) {
  function refresh() {
    qc.invalidateQueries({ queryKey: ['form', form.id] });
  }

  return (
    <Container fluid className="mt-4">
      <Row>
        <Col lg={7}>
          <Card>
            <Card.Body>
              <div className="d-flex justify-content-between align-items-start mb-3">
                <h2 className="h4 mb-0"><i className="bi bi-pencil-square me-2"></i>Edit form</h2>
                <Link to={`/forms/${form.id}`} className="btn btn-sm btn-secondary">
                  <i className="bi bi-x-lg me-1"></i>Done
                </Link>
              </div>
              <FormNameEditor form={form} onSaved={refresh} />
              <hr />
              <h5 className="mb-2"><i className="bi bi-list-ul me-2"></i>Fields</h5>
              {form.fields.length === 0 && <p className="text-muted">No fields yet. Add one below.</p>}
              {form.fields.map((field, i) => (
                <FieldEditor
                  key={field.id}
                  form={form}
                  field={field}
                  fieldTypes={fieldTypes}
                  isFirst={i === 0}
                  isLast={i === form.fields.length - 1}
                  onChanged={refresh}
                />
              ))}
              <AddField form={form} fieldTypes={fieldTypes} onAdded={refresh} />
            </Card.Body>
          </Card>
        </Col>
        <Col lg={5} className="mt-3 mt-lg-0">
          <Card>
            <Card.Body>
              <h5 className="mb-3"><i className="bi bi-eye me-2"></i>Preview</h5>
              <FormPreview form={form} />
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

function FormNameEditor({ form, onSaved }: { form: CrmForm; onSaved: () => void }) {
  const [name, setName] = useState(form.name);

  const save = useMutation({
    mutationFn: (next: string) => updateForm(form.id, { name: next }),
    onSuccess: onSaved,
  });

  function onBlur() {
    const trimmed = name.trim();
    if (trimmed && trimmed !== form.name) save.mutate(trimmed);
    else setName(form.name);
  }

  return (
    <>
      <Form.Group controlId="form-name">
        <Form.Label>Name</Form.Label>
        <Form.Control
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={onBlur}
          maxLength={255}
        />
      </Form.Group>
      {save.isError && <Alert variant="danger" className="mt-2">{(save.error as Error).message}</Alert>}
    </>
  );
}

interface FieldEditorProps {
  form: CrmForm;
  field: FormField;
  fieldTypes: FieldType[];
  isFirst: boolean;
  isLast: boolean;
  onChanged: () => void;
}

function FieldEditor({ form, field, fieldTypes, isFirst, isLast, onChanged }: FieldEditorProps) {
  const [name, setName] = useState(field.name);
  const [label, setLabel] = useState(field.label);
  const [placeholder, setPlaceholder] = useState(field.placeholder);
  const [help, setHelp] = useState(field.help);

  const save = useMutation({
    mutationFn: (patch: Parameters<typeof updateField>[2]) => updateField(form.id, field.id, patch),
    onSuccess: onChanged,
  });

  const remove = useMutation({
    mutationFn: () => deleteField(form.id, field.id),
    onSuccess: onChanged,
  });

  const move = useMutation({
    mutationFn: (direction: 'up' | 'down') => {
      const ids = form.fields.map((f) => f.id);
      const idx = ids.indexOf(field.id);
      const swapWith = direction === 'up' ? idx - 1 : idx + 1;
      [ids[idx], ids[swapWith]] = [ids[swapWith], ids[idx]];
      return reorderFields(form.id, ids);
    },
    onSuccess: onChanged,
  });

  function blurField<K extends 'name' | 'label' | 'placeholder' | 'help'>(key: K, value: string) {
    if (value === field[key]) return;
    if ((key === 'name' || key === 'label') && value.trim() === '') {
      if (key === 'name') setName(field.name);
      if (key === 'label') setLabel(field.label);
      return;
    }
    save.mutate({ [key]: value } as Parameters<typeof updateField>[2]);
  }

  function changeType(nextTypeId: number) {
    if (nextTypeId === field.fieldTypeId) return;
    save.mutate({ fieldTypeId: nextTypeId });
  }

  const showOptions = OPTION_TYPE_NAMES.has(field.fieldTypeName);

  return (
    <Card className="mb-3">
      <Card.Body>
        <div className="d-flex justify-content-between align-items-center mb-2">
          <strong>Field {field.position + 1}</strong>
          <div className="d-flex gap-1">
            <Button size="sm" variant="secondary" disabled={isFirst || move.isPending} onClick={() => move.mutate('up')} aria-label={`Move ${field.label} up`}>
              <i className="bi bi-arrow-up"></i>
            </Button>
            <Button size="sm" variant="secondary" disabled={isLast || move.isPending} onClick={() => move.mutate('down')} aria-label={`Move ${field.label} down`}>
              <i className="bi bi-arrow-down"></i>
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={remove.isPending}
              onClick={() => {
                if (confirm(`Delete field "${field.label}"?`)) remove.mutate();
              }}
              aria-label={`Delete ${field.label}`}
            >
              <i className="bi bi-trash"></i>
            </Button>
          </div>
        </div>
        {save.isError && <Alert variant="danger">{(save.error as Error).message}</Alert>}
        {remove.isError && <Alert variant="danger">{(remove.error as Error).message}</Alert>}
        <Row>
          <Col md={6}>
            <Form.Group className="mb-2" controlId={`field-${field.id}-type`}>
              <Form.Label>Type</Form.Label>
              <Form.Select value={field.fieldTypeId} onChange={(e) => changeType(Number(e.target.value))}>
                {fieldTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Form.Select>
            </Form.Group>
          </Col>
          <Col md={6}>
            <Form.Group className="mb-2" controlId={`field-${field.id}-name`}>
              <Form.Label>Name</Form.Label>
              <Form.Control
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => blurField('name', name)}
                maxLength={255}
              />
            </Form.Group>
          </Col>
        </Row>
        <Form.Group className="mb-2" controlId={`field-${field.id}-label`}>
          <Form.Label>Label</Form.Label>
          <Form.Control
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onBlur={() => blurField('label', label)}
            maxLength={255}
          />
        </Form.Group>
        <Form.Group className="mb-2" controlId={`field-${field.id}-placeholder`}>
          <Form.Label>Placeholder</Form.Label>
          <Form.Control
            value={placeholder}
            onChange={(e) => setPlaceholder(e.target.value)}
            onBlur={() => blurField('placeholder', placeholder)}
            maxLength={255}
          />
        </Form.Group>
        <Form.Group className="mb-2" controlId={`field-${field.id}-help`}>
          <Form.Label>Help text</Form.Label>
          <Form.Control
            as="textarea"
            rows={2}
            value={help}
            onChange={(e) => setHelp(e.target.value)}
            onBlur={() => blurField('help', help)}
            maxLength={255}
          />
        </Form.Group>
        {showOptions && <OptionEditor form={form} field={field} onChanged={onChanged} />}
      </Card.Body>
    </Card>
  );
}

function OptionEditor({ form, field, onChanged }: { form: CrmForm; field: FormField; onChanged: () => void }) {
  const [adding, setAdding] = useState('');

  const add = useMutation({
    mutationFn: (name: string) => addFieldOption(form.id, field.id, name),
    onSuccess: () => { setAdding(''); onChanged(); },
  });

  function submitAdd() {
    const trimmed = adding.trim();
    if (trimmed) add.mutate(trimmed);
  }

  return (
    <div className="border-top pt-2 mt-2">
      <div className="text-muted small mb-2">Options</div>
      {field.options.length === 0 && <p className="text-muted small">No options yet.</p>}
      {field.options.map((option, i) => (
        <OptionRow
          key={option.id}
          form={form}
          field={field}
          option={option}
          isFirst={i === 0}
          isLast={i === field.options.length - 1}
          onChanged={onChanged}
        />
      ))}
      <div className="d-flex gap-2 align-items-start">
        <Form.Control
          size="sm"
          placeholder="New option"
          value={adding}
          maxLength={255}
          onChange={(e) => setAdding(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitAdd(); } }}
        />
        <Button
          size="sm"
          variant="primary"
          onClick={submitAdd}
          disabled={add.isPending || !adding.trim()}
          aria-label="Add option"
        >
          <i className="bi bi-plus-lg"></i>
        </Button>
      </div>
      {add.isError && <Alert variant="danger" className="mt-2">{(add.error as Error).message}</Alert>}
    </div>
  );
}

interface OptionRowProps {
  form: CrmForm;
  field: FormField;
  option: FormFieldOption;
  isFirst: boolean;
  isLast: boolean;
  onChanged: () => void;
}

function OptionRow({ form, field, option, isFirst, isLast, onChanged }: OptionRowProps) {
  const [name, setName] = useState(option.name);

  const save = useMutation({
    mutationFn: (next: string) => updateFieldOption(form.id, field.id, option.id, next),
    onSuccess: onChanged,
  });

  const remove = useMutation({
    mutationFn: () => deleteFieldOption(form.id, field.id, option.id),
    onSuccess: onChanged,
  });

  const move = useMutation({
    mutationFn: (direction: 'up' | 'down') => {
      const ids = field.options.map((o) => o.id);
      const idx = ids.indexOf(option.id);
      const swapWith = direction === 'up' ? idx - 1 : idx + 1;
      [ids[idx], ids[swapWith]] = [ids[swapWith], ids[idx]];
      return reorderFieldOptions(form.id, field.id, ids);
    },
    onSuccess: onChanged,
  });

  function onBlur() {
    const trimmed = name.trim();
    if (!trimmed) { setName(option.name); return; }
    if (trimmed !== option.name) save.mutate(trimmed);
  }

  return (
    <div className="d-flex gap-2 align-items-center mb-2">
      <Form.Control
        size="sm"
        value={name}
        maxLength={255}
        onChange={(e) => setName(e.target.value)}
        onBlur={onBlur}
      />
      <Button size="sm" variant="secondary" disabled={isFirst || move.isPending} onClick={() => move.mutate('up')} aria-label={`Move ${option.name} up`}>
        <i className="bi bi-arrow-up"></i>
      </Button>
      <Button size="sm" variant="secondary" disabled={isLast || move.isPending} onClick={() => move.mutate('down')} aria-label={`Move ${option.name} down`}>
        <i className="bi bi-arrow-down"></i>
      </Button>
      <Button size="sm" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()} aria-label={`Delete option ${option.name}`}>
        <i className="bi bi-trash"></i>
      </Button>
    </div>
  );
}

function AddField({ form, fieldTypes, onAdded }: { form: CrmForm; fieldTypes: FieldType[]; onAdded: () => void }) {
  const [typeId, setTypeId] = useState(fieldTypes[0]?.id ?? 0);
  const [name, setName] = useState('');
  const [label, setLabel] = useState('');

  const add = useMutation({
    mutationFn: () => addField(form.id, { fieldTypeId: typeId, name: name.trim(), label: label.trim() }),
    onSuccess: () => { setName(''); setLabel(''); onAdded(); },
  });

  const canSubmit = name.trim().length > 0 && label.trim().length > 0 && typeId > 0;

  return (
    <Card className="mt-3 bg-light">
      <Card.Body>
        <h6><i className="bi bi-plus-square me-2"></i>Add field</h6>
        <Row>
          <Col md={4}>
            <Form.Group className="mb-2" controlId="add-field-type">
              <Form.Label>Type</Form.Label>
              <Form.Select value={typeId} onChange={(e) => setTypeId(Number(e.target.value))}>
                {fieldTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Form.Select>
            </Form.Group>
          </Col>
          <Col md={4}>
            <Form.Group className="mb-2" controlId="add-field-name">
              <Form.Label>Name</Form.Label>
              <Form.Control value={name} maxLength={255} onChange={(e) => setName(e.target.value)} />
            </Form.Group>
          </Col>
          <Col md={4}>
            <Form.Group className="mb-2" controlId="add-field-label">
              <Form.Label>Label</Form.Label>
              <Form.Control value={label} maxLength={255} onChange={(e) => setLabel(e.target.value)} />
            </Form.Group>
          </Col>
        </Row>
        {add.isError && <Alert variant="danger">{(add.error as Error).message}</Alert>}
        <Button
          size="sm"
          variant="primary"
          disabled={!canSubmit || add.isPending}
          onClick={() => add.mutate()}
          aria-label="Add field"
        >
          <i className="bi bi-plus-lg"></i>
        </Button>
      </Card.Body>
    </Card>
  );
}

function FormPreview({ form }: { form: CrmForm }) {
  if (form.fields.length === 0) {
    return <p className="text-muted">Add a field to see the preview.</p>;
  }
  return (
    <Form>
      <h5 className="mb-3">{form.name || <em className="text-muted">Untitled</em>}</h5>
      {form.fields.map((field) => (
        <Form.Group key={field.id} className="mb-3" controlId={`preview-field-${field.id}`}>
          {field.fieldTypeName === 'checkbox' ? (
            <Form.Check type="checkbox" label={field.label} disabled />
          ) : field.fieldTypeName === 'checkboxes' ? (
            <>
              <Form.Label>{field.label}</Form.Label>
              {field.options.length === 0 && <p className="text-muted small">No options.</p>}
              {field.options.map((o) => (
                <Form.Check
                  key={o.id}
                  type="checkbox"
                  label={o.name}
                  disabled
                  id={`preview-field-${field.id}-option-${o.id}`}
                />
              ))}
            </>
          ) : field.fieldTypeName === 'radio' ? (
            <>
              <Form.Label>{field.label}</Form.Label>
              {field.options.length === 0 && <p className="text-muted small">No options.</p>}
              {field.options.map((o) => (
                <Form.Check
                  key={o.id}
                  type="radio"
                  name={`preview-field-${field.id}`}
                  label={o.name}
                  disabled
                  id={`preview-field-${field.id}-option-${o.id}`}
                />
              ))}
            </>
          ) : field.fieldTypeName === 'select' ? (
            <>
              <Form.Label>{field.label}</Form.Label>
              <Form.Select disabled>
                <option>{field.placeholder || 'Select…'}</option>
                {field.options.map((o) => <option key={o.id}>{o.name}</option>)}
              </Form.Select>
            </>
          ) : field.fieldTypeName === 'textarea' ? (
            <>
              <Form.Label>{field.label}</Form.Label>
              <Form.Control as="textarea" rows={3} placeholder={field.placeholder || undefined} disabled />
            </>
          ) : (
            <>
              <Form.Label>{field.label}</Form.Label>
              <Form.Control
                type={PREVIEW_INPUT_TYPE[field.fieldTypeName] ?? 'text'}
                placeholder={field.placeholder || undefined}
                disabled
              />
            </>
          )}
          {field.help && <Form.Text className="text-muted">{field.help}</Form.Text>}
        </Form.Group>
      ))}
    </Form>
  );
}
