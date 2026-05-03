import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Button, Container, Form, Modal, Spinner, Table } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  convertLead,
  createLead,
  deleteLead,
  listLeads,
  listLeadStatuses,
  updateLead,
} from './api';
import type { Lead, LeadStatus } from './api';

const PAGE_SIZE = 20;

const leadSchema = z.object({
  firstName: z.string().max(255),
  lastName: z.string().min(1, 'Last name is required').max(255),
  companyName: z.string().max(255),
  phone: z.string().max(50),
  email: z.string().max(255),
  leadStatusId: z.coerce.number().int().positive('Pick a status'),
}).refine((v) => v.email.trim().length > 0 || v.phone.trim().length > 0, {
  message: 'Email or phone is required',
  path: ['email'],
});
type LeadInput = z.input<typeof leadSchema>;
type LeadValues = z.output<typeof leadSchema>;

type ModalState =
  | { kind: 'closed' }
  | { kind: 'create' }
  | { kind: 'edit'; lead: Lead }
  | { kind: 'delete'; lead: Lead }
  | { kind: 'convert'; lead: Lead };

function statusVariant(name: string): string {
  switch (name) {
    case 'new': return 'primary';
    case 'contacted': return 'info';
    case 'qualified': return 'success';
    case 'unqualified': return 'warning';
    case 'converted': return 'dark';
    case 'lost': return 'secondary';
    default: return 'secondary';
  }
}

export default function LeadsListPage() {
  const [leadStatusId, setLeadStatusId] = useState<number | undefined>();
  const [modal, setModal] = useState<ModalState>({ kind: 'closed' });
  const sentinelRef = useRef<HTMLTableRowElement | null>(null);

  const leads = useInfiniteQuery({
    queryKey: ['leads', { leadStatusId }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listLeads({ leadStatusId, page: pageParam, size: PAGE_SIZE }),
    getNextPageParam: (last) =>
      last.page.number + 1 < last.page.totalPages ? last.page.number + 1 : undefined,
  });

  const rows = useMemo(
    () => leads.data?.pages.flatMap((p) => p.content) ?? [],
    [leads.data],
  );

  const statuses = useQuery({
    queryKey: ['lead-statuses'],
    queryFn: listLeadStatuses,
  });

  const fetchNextPage = leads.fetchNextPage;
  useEffect(() => {
    if (!leads.hasNextPage) return;
    let inflight = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      if (inflight) return;
      inflight = true;
      fetchNextPage().finally(() => { inflight = false; });
    });
    observer.observe(sentinelRef.current!);
    return () => observer.disconnect();
  }, [leads.hasNextPage, fetchNextPage]);

  function close() { setModal({ kind: 'closed' }); }

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-funnel me-2"></i>Leads</h1>
        <Button
          size="sm"
          variant="primary"
          onClick={() => setModal({ kind: 'create' })}
        ><i className="bi bi-plus-lg me-1"></i>New</Button>
      </div>

      <div className="row g-2 mb-3">
        <div className="col-md-4">
          <Form.Select
            aria-label="Status filter"
            value={leadStatusId ?? ''}
            onChange={(e) => setLeadStatusId(e.target.value ? Number(e.target.value) : undefined)}
          >
            <option value="">All statuses</option>
            {(statuses.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </Form.Select>
        </div>
      </div>

      {leads.isLoading && <Spinner animation="border" />}
      {leads.isError && <Alert variant="danger">{(leads.error as Error).message}</Alert>}

      {leads.data && (
        <Table hover responsive>
          <thead>
            <tr>
              <th>Name</th>
              <th>Company</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Status</th>
              <th className="text-end" style={{ width: 1 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} className="text-center text-muted">No leads.</td></tr>
            )}
            {rows.map((l) => (
              <tr key={l.id}>
                <td>{[l.firstName, l.lastName].filter(Boolean).join(' ')}</td>
                <td>{l.companyName || '—'}</td>
                <td>{l.email || '—'}</td>
                <td>{l.phone || '—'}</td>
                <td><Badge bg={statusVariant(l.leadStatusName)}>{l.leadStatusName}</Badge></td>
                <td className="text-end text-nowrap">
                  <Button
                    size="sm"
                    variant="success"
                    className="me-1"
                    disabled={l.leadStatusName === 'converted'}
                    onClick={() => setModal({ kind: 'convert', lead: l })}
                  ><i className="bi bi-arrow-right-circle me-1"></i>Convert</Button>
                  <Button
                    size="sm"
                    variant="primary"
                    className="me-1"
                    onClick={() => setModal({ kind: 'edit', lead: l })}
                  ><i className="bi bi-pencil-square me-1"></i>Edit</Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={l.converted}
                    title={l.converted ? 'Cannot delete: lead has been converted to a contact' : undefined}
                    onClick={() => setModal({ kind: 'delete', lead: l })}
                  ><i className="bi bi-trash me-1"></i>Delete</Button>
                </td>
              </tr>
            ))}
            {leads.hasNextPage && (
              <tr ref={sentinelRef} data-testid="leads-scroll-sentinel">
                <td colSpan={6} className="text-center text-muted py-3">
                  {leads.isFetchingNextPage
                    ? <Spinner animation="border" size="sm" />
                    : 'Scroll for more…'}
                </td>
              </tr>
            )}
          </tbody>
        </Table>
      )}

      {modal.kind === 'create' && (
        <LeadFormModal mode="create" statuses={statuses.data ?? []} onClose={close} />
      )}
      {modal.kind === 'edit' && (
        <LeadFormModal mode="edit" lead={modal.lead} statuses={statuses.data ?? []} onClose={close} />
      )}
      {modal.kind === 'delete' && (
        <DeleteLeadModal lead={modal.lead} onClose={close} />
      )}
      {modal.kind === 'convert' && (
        <ConvertLeadModal lead={modal.lead} onClose={close} />
      )}
    </Container>
  );
}

interface FormModalProps {
  statuses: LeadStatus[];
  onClose: () => void;
}

type LeadFormModalProps =
  | (FormModalProps & { mode: 'create'; lead?: undefined })
  | (FormModalProps & { mode: 'edit'; lead: Lead });

function LeadFormModal(props: LeadFormModalProps) {
  const { mode, statuses, onClose } = props;
  const qc = useQueryClient();
  const defaultStatusId = useMemo(() => {
    if (mode === 'edit') return props.lead.leadStatusId;
    return statuses.find((s) => s.name === 'new')?.id ?? 0;
  }, [mode, statuses, props]);

  const { register, handleSubmit, formState: { errors } } = useForm<LeadInput, unknown, LeadValues>({
    resolver: zodResolver(leadSchema),
    defaultValues: mode === 'edit' ? {
      firstName: props.lead.firstName,
      lastName: props.lead.lastName,
      companyName: props.lead.companyName,
      phone: props.lead.phone,
      email: props.lead.email,
      leadStatusId: props.lead.leadStatusId,
    } : {
      firstName: '',
      lastName: '',
      companyName: '',
      phone: '',
      email: '',
      leadStatusId: defaultStatusId,
    },
  });

  const mutation = useMutation({
    mutationFn: (values: LeadValues) => {
      const payload = {
        firstName: values.firstName || undefined,
        lastName: values.lastName,
        companyName: values.companyName || undefined,
        phone: values.phone || undefined,
        email: values.email || undefined,
        leadStatusId: values.leadStatusId,
      };
      return mode === 'edit'
        ? updateLead(props.lead.id, payload)
        : createLead(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leads'] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <Modal.Header closeButton>
          <Modal.Title>
            <i className={`bi ${mode === 'edit' ? 'bi-pencil-square' : 'bi-plus-lg'} me-2`}></i>
            {mode === 'edit' ? 'Edit Lead' : 'New Lead'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Form.Group className="mb-3" controlId="lead-first-name">
            <Form.Label>First name</Form.Label>
            <Form.Control
              autoFocus
              isInvalid={!!errors.firstName}
              {...register('firstName')}
            />
            <Form.Control.Feedback type="invalid">{errors.firstName?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" controlId="lead-last-name">
            <Form.Label>Last name</Form.Label>
            <Form.Control
              isInvalid={!!errors.lastName}
              {...register('lastName')}
            />
            <Form.Control.Feedback type="invalid">{errors.lastName?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" controlId="lead-company">
            <Form.Label>Company name</Form.Label>
            <Form.Control
              isInvalid={!!errors.companyName}
              {...register('companyName')}
            />
            <Form.Control.Feedback type="invalid">{errors.companyName?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" controlId="lead-email">
            <Form.Label>Email</Form.Label>
            <Form.Control
              type="email"
              isInvalid={!!errors.email}
              {...register('email')}
            />
            <Form.Control.Feedback type="invalid">{errors.email?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" controlId="lead-phone">
            <Form.Label>Phone</Form.Label>
            <Form.Control
              isInvalid={!!errors.phone}
              {...register('phone')}
            />
            <Form.Control.Feedback type="invalid">{errors.phone?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group controlId="lead-status">
            <Form.Label>Status</Form.Label>
            <Form.Select
              isInvalid={!!errors.leadStatusId}
              {...register('leadStatusId')}
            >
              <option value={0}>Select a status…</option>
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Form.Select>
            <Form.Control.Feedback type="invalid">{errors.leadStatusId?.message}</Form.Control.Feedback>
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

function DeleteLeadModal({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteLead(lead.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leads'] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="bi bi-trash me-2"></i>
          Delete Lead
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
        <p className="mb-0">
          Delete <strong>{[lead.firstName, lead.lastName].filter(Boolean).join(' ')}</strong>?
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

function ConvertLeadModal({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: () => convertLead(lead.id),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['companies'] });
      qc.invalidateQueries({ queryKey: ['contacts'] });
      onClose();
      navigate(`/companies/${result.companyId}`);
    },
  });

  const missingCompany = !lead.companyName;
  const missingFirstName = !lead.firstName;
  const blocked = missingCompany || missingFirstName;

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="bi bi-arrow-right-circle me-2"></i>
          Convert Lead
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
        {blocked && (
          <Alert variant="warning">
            Cannot convert: {missingCompany && <span>company name is required</span>}
            {missingCompany && missingFirstName && <span>; </span>}
            {missingFirstName && <span>first name is required</span>}.
          </Alert>
        )}
        {!blocked && (
          <p className="mb-0">
            Convert <strong>{[lead.firstName, lead.lastName].filter(Boolean).join(' ')}</strong> at{' '}
            <strong>{lead.companyName}</strong> into a company and contact?
          </p>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button size="sm" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
          <i className="bi bi-x-lg me-1"></i>Cancel
        </Button>
        <Button
          size="sm"
          variant="success"
          disabled={mutation.isPending || blocked}
          onClick={() => mutation.mutate()}
        >
          <i className="bi bi-check-lg me-1"></i>
          {mutation.isPending ? 'Converting…' : 'Convert'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
