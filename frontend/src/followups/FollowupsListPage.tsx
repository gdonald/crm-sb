import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Button, Container, Form, Modal, Spinner, Table } from 'react-bootstrap';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useController, useForm } from 'react-hook-form';
import type { ControllerRenderProps } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Typeahead } from 'react-bootstrap-typeahead';
import 'react-bootstrap-typeahead/css/Typeahead.css';
import {
  createFollowup,
  deleteFollowup,
  listFollowups,
  listFollowupTypes,
  updateFollowup,
} from './api';
import type { Followup, FollowupType } from './api';
import { listContacts } from '../contacts/api';
import type { Contact } from '../contacts/api';

const PAGE_SIZE = 20;

const followupSchema = z.object({
  contactId: z.coerce.number().int().positive('Pick a contact'),
  followupTypeId: z.coerce.number().int().positive('Pick a type'),
  whenAt: z.string().min(1, 'Date and time required'),
  completed: z.boolean(),
  notes: z.string().max(10_000),
});
type FollowupInput = z.input<typeof followupSchema>;
type FollowupValues = z.output<typeof followupSchema>;

type ModalState =
  | { kind: 'closed' }
  | { kind: 'create' }
  | { kind: 'edit'; followup: Followup }
  | { kind: 'delete'; followup: Followup };

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localToIso(local: string): string {
  return new Date(local).toISOString();
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString();
}

export default function FollowupsListPage() {
  const [contactId, setContactId] = useState<number | undefined>();
  const [modal, setModal] = useState<ModalState>({ kind: 'closed' });
  const sentinelRef = useRef<HTMLTableRowElement | null>(null);

  const followups = useInfiniteQuery({
    queryKey: ['followups', { contactId }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listFollowups({
      contactId, page: pageParam, size: PAGE_SIZE,
    }),
    getNextPageParam: (last) =>
      last.page.number + 1 < last.page.totalPages ? last.page.number + 1 : undefined,
  });

  const rows = useMemo(
    () => followups.data?.pages.flatMap((p) => p.content) ?? [],
    [followups.data],
  );

  const contacts = useQuery({
    queryKey: ['contacts-lookup'],
    queryFn: () => listContacts({ size: 200 }),
  });

  const contactOptions = useMemo(
    () => contacts.data?.content ?? [],
    [contacts.data],
  );

  const contactName = useMemo(() => {
    const map = new Map<number, string>();
    contactOptions.forEach((c) => map.set(c.id, [c.firstName, c.lastName].filter(Boolean).join(' ')));
    return (id: number) => map.get(id) ?? `#${id}`;
  }, [contactOptions]);

  const types = useQuery({
    queryKey: ['followup-types'],
    queryFn: listFollowupTypes,
  });

  const typeName = useMemo(() => {
    const map = new Map<number, string>();
    (types.data ?? []).forEach((t) => map.set(t.id, t.name));
    return (id: number) => map.get(id) ?? `#${id}`;
  }, [types.data]);

  const fetchNextPage = followups.fetchNextPage;
  useEffect(() => {
    if (!followups.hasNextPage) return;
    let inflight = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      if (inflight) return;
      inflight = true;
      fetchNextPage().finally(() => { inflight = false; });
    });
    observer.observe(sentinelRef.current!);
    return () => observer.disconnect();
  }, [followups.hasNextPage, fetchNextPage]);

  function close() { setModal({ kind: 'closed' }); }

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-bell me-2"></i>Followups</h1>
        <Button
          size="sm"
          variant="primary"
          onClick={() => setModal({ kind: 'create' })}
        ><i className="bi bi-plus-lg me-1"></i>New</Button>
      </div>

      <div className="row g-2 mb-3">
        <div className="col-md-6">
          <Typeahead
            id="followups-contact-filter"
            inputProps={{ 'aria-label': 'Contact filter' }}
            options={contactOptions}
            labelKey={(c) => [(c as Contact).firstName, (c as Contact).lastName].filter(Boolean).join(' ')}
            placeholder="All contacts"
            isLoading={contacts.isLoading}
            selected={contactOptions.filter((c) => c.id === contactId)}
            onChange={(picks) => setContactId((picks[0] as Contact | undefined)?.id)}
            clearButton
          />
        </div>
      </div>

      {followups.isLoading && <Spinner animation="border" />}
      {followups.isError && <Alert variant="danger">{(followups.error as Error).message}</Alert>}

      {followups.data && (
        <Table hover responsive>
          <thead>
            <tr>
              <th>When</th>
              <th>Contact</th>
              <th>Type</th>
              <th>Notes</th>
              <th>Status</th>
              <th className="text-end" style={{ width: 1 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} className="text-center text-muted">No followups.</td></tr>
            )}
            {rows.map((f) => (
              <tr key={f.id}>
                <td>{formatWhen(f.whenAt)}</td>
                <td>{contactName(f.contactId)}</td>
                <td>{typeName(f.followupTypeId)}</td>
                <td>{f.notes || '—'}</td>
                <td>
                  {f.completed
                    ? <Badge bg="success">Done</Badge>
                    : <Badge bg="secondary">Pending</Badge>}
                </td>
                <td className="text-end text-nowrap">
                  <Button
                    size="sm"
                    variant="primary"
                    className="me-1"
                    onClick={() => setModal({ kind: 'edit', followup: f })}
                  ><i className="bi bi-pencil-square me-1"></i>Edit</Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setModal({ kind: 'delete', followup: f })}
                  ><i className="bi bi-trash me-1"></i>Delete</Button>
                </td>
              </tr>
            ))}
            {followups.hasNextPage && (
              <tr ref={sentinelRef} data-testid="followups-scroll-sentinel">
                <td colSpan={6} className="text-center text-muted py-3">
                  {followups.isFetchingNextPage
                    ? <Spinner animation="border" size="sm" />
                    : 'Scroll for more…'}
                </td>
              </tr>
            )}
          </tbody>
        </Table>
      )}

      {modal.kind === 'create' && (
        <FollowupFormModal mode="create" onClose={close} />
      )}
      {modal.kind === 'edit' && (
        <FollowupFormModal mode="edit" followup={modal.followup} onClose={close} />
      )}
      {modal.kind === 'delete' && (
        <DeleteFollowupModal followup={modal.followup} onClose={close} />
      )}
    </Container>
  );
}

interface FormModalProps {
  onClose: () => void;
}

type FollowupFormModalProps =
  | (FormModalProps & { mode: 'create'; followup?: undefined })
  | (FormModalProps & { mode: 'edit'; followup: Followup });

interface ContactFieldProps {
  field: Pick<ControllerRenderProps, 'value' | 'onChange' | 'onBlur'>;
  error: { message?: string } | undefined;
}

function ContactField({ field, error }: ContactFieldProps) {
  const contacts = useQuery({
    queryKey: ['contacts-lookup'],
    queryFn: () => listContacts({ size: 200 }),
  });
  const options = contacts.data?.content ?? [];

  return (
    <Form.Group className="mb-3" controlId="followup-contact">
      <Form.Label>Contact</Form.Label>
      <Typeahead
        id="followup-contact-typeahead"
        inputProps={{ id: 'followup-contact' }}
        options={options}
        labelKey={(c) => [(c as Contact).firstName, (c as Contact).lastName].filter(Boolean).join(' ')}
        placeholder="Search contacts…"
        isInvalid={!!error}
        isLoading={contacts.isLoading}
        selected={options.filter((c: Contact) => c.id === field.value)}
        onChange={(picks) => field.onChange((picks[0] as Contact | undefined)?.id ?? 0)}
        onBlur={field.onBlur}
      />
      {error && <div className="invalid-feedback d-block">{error.message}</div>}
    </Form.Group>
  );
}

interface TypeFieldProps {
  field: Pick<ControllerRenderProps, 'value' | 'onChange' | 'onBlur'>;
  error: { message?: string } | undefined;
}

function TypeField({ field, error }: TypeFieldProps) {
  const types = useQuery({
    queryKey: ['followup-types'],
    queryFn: listFollowupTypes,
  });
  const options = types.data ?? [];

  return (
    <Form.Group className="mb-3" controlId="followup-type">
      <Form.Label>Type</Form.Label>
      <Form.Select
        id="followup-type"
        isInvalid={!!error}
        value={field.value}
        onChange={(e) => field.onChange(Number(e.target.value))}
        onBlur={field.onBlur}
      >
        <option value={0}>Select a type…</option>
        {options.map((t: FollowupType) => (
          <option key={t.id} value={t.id}>{t.name}</option>
        ))}
      </Form.Select>
      {error && <Form.Control.Feedback type="invalid">{error.message}</Form.Control.Feedback>}
    </Form.Group>
  );
}

function FollowupFormModal(props: FollowupFormModalProps) {
  const { mode, onClose } = props;
  const qc = useQueryClient();

  const { register, handleSubmit, control, formState: { errors } } = useForm<FollowupInput, unknown, FollowupValues>({
    resolver: zodResolver(followupSchema),
    defaultValues: mode === 'edit' ? {
      contactId: props.followup.contactId,
      followupTypeId: props.followup.followupTypeId,
      whenAt: toLocalInput(props.followup.whenAt),
      completed: props.followup.completed,
      notes: props.followup.notes,
    } : { contactId: 0, followupTypeId: 0, whenAt: '', completed: false, notes: '' },
  });
  const contact = useController({ control, name: 'contactId' });
  const type = useController({ control, name: 'followupTypeId' });

  const mutation = useMutation({
    mutationFn: (values: FollowupValues) => {
      const payload = {
        contactId: values.contactId,
        followupTypeId: values.followupTypeId,
        whenAt: localToIso(values.whenAt),
        completed: values.completed,
        notes: values.notes,
      };
      return mode === 'edit'
        ? updateFollowup(props.followup.id, payload)
        : createFollowup(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['followups'] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <Modal.Header closeButton>
          <Modal.Title>
            <i className={`bi ${mode === 'edit' ? 'bi-pencil-square' : 'bi-plus-lg'} me-2`}></i>
            {mode === 'edit' ? 'Edit Followup' : 'New Followup'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <ContactField field={contact.field} error={errors.contactId} />
          <TypeField field={type.field} error={errors.followupTypeId} />
          <Form.Group className="mb-3" controlId="followup-when">
            <Form.Label>When</Form.Label>
            <Form.Control
              type="datetime-local"
              isInvalid={!!errors.whenAt}
              {...register('whenAt')}
            />
            <Form.Control.Feedback type="invalid">{errors.whenAt?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" controlId="followup-notes">
            <Form.Label>Notes</Form.Label>
            <Form.Control
              as="textarea"
              rows={3}
              isInvalid={!!errors.notes}
              {...register('notes')}
            />
            <Form.Control.Feedback type="invalid">{errors.notes?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group controlId="followup-completed">
            <Form.Check
              type="checkbox"
              label="Completed"
              {...register('completed')}
            />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button size="sm" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            <i className="bi bi-x-lg me-1"></i>Cancel
          </Button>
          <Button size="sm" type="submit" variant="primary" disabled={mutation.isPending}>
            <i className="bi bi-check-lg me-1"></i>
            {mutation.isPending ? 'Saving…' : 'Save'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

function DeleteFollowupModal({ followup, onClose }: { followup: Followup; onClose: () => void }) {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteFollowup(followup.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['followups'] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="bi bi-trash me-2"></i>
          Delete Followup
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
        <p className="mb-0">
          Delete followup scheduled for <strong>{formatWhen(followup.whenAt)}</strong>?
        </p>
      </Modal.Body>
      <Modal.Footer>
        <Button size="sm" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
          <i className="bi bi-x-lg me-1"></i>Cancel
        </Button>
        <Button size="sm" variant="danger" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
          <i className="bi bi-trash me-1"></i>
          {mutation.isPending ? 'Deleting…' : 'Delete'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
