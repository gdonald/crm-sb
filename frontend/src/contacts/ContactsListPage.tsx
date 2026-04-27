import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Container, Form, InputGroup, Modal, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useController, useForm } from 'react-hook-form';
import type { ControllerRenderProps } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Typeahead } from 'react-bootstrap-typeahead';
import 'react-bootstrap-typeahead/css/Typeahead.css';
import { createContact, deleteContact, listContacts, updateContact } from './api';
import type { Contact, SortColumn, SortDir } from './api';
import { listCompanies } from '../companies/api';
import type { Company } from '../companies/api';

const PAGE_SIZE = 20;

const contactSchema = z.object({
  companyId: z.coerce.number().int().positive('Pick a company'),
  firstName: z.string().min(1, 'First name is required').max(255),
  lastName: z.string().max(255),
  email: z.string().max(255),
});
type ContactInput = z.input<typeof contactSchema>;
type ContactValues = z.output<typeof contactSchema>;

type ModalState =
  | { kind: 'closed' }
  | { kind: 'create' }
  | { kind: 'edit'; contact: Contact }
  | { kind: 'delete'; contact: Contact };

export default function ContactsListPage() {
  const [pendingQ, setPendingQ] = useState('');
  const [q, setQ] = useState('');
  const [companyId, setCompanyId] = useState<number | undefined>();
  const [sortColumn, setSortColumn] = useState<SortColumn>('firstName');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [modal, setModal] = useState<ModalState>({ kind: 'closed' });
  const sentinelRef = useRef<HTMLTableRowElement | null>(null);

  function toggleSort(column: SortColumn) {
    if (column === sortColumn) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(column);
      setSortDir('asc');
    }
  }

  useEffect(() => {
    const trimmed = pendingQ.trim();
    if (trimmed.length === 1) return;
    const id = setTimeout(() => setQ(trimmed), 300);
    return () => clearTimeout(id);
  }, [pendingQ]);

  const contacts = useInfiniteQuery({
    queryKey: ['contacts', { q, companyId, sortColumn, sortDir }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listContacts({
      q, companyId, page: pageParam, size: PAGE_SIZE, sortColumn, sortDir,
    }),
    getNextPageParam: (last) =>
      last.page.number + 1 < last.page.totalPages ? last.page.number + 1 : undefined,
  });

  const rows = useMemo(
    () => contacts.data?.pages.flatMap((p) => p.content) ?? [],
    [contacts.data],
  );

  const companies = useQuery({
    queryKey: ['companies-lookup'],
    queryFn: () => listCompanies('', 0, 200),
  });

  const companyOptions = useMemo(
    () => companies.data?.content ?? [],
    [companies.data],
  );

  const companyName = useMemo(() => {
    const map = new Map<number, string>();
    companyOptions.forEach((c) => map.set(c.id, c.name));
    return (id: number) => map.get(id) ?? `#${id}`;
  }, [companyOptions]);

  const fetchNextPage = contacts.fetchNextPage;
  useEffect(() => {
    if (!contacts.hasNextPage) return;
    let inflight = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      if (inflight) return;
      inflight = true;
      fetchNextPage().finally(() => { inflight = false; });
    });
    observer.observe(sentinelRef.current!);
    return () => observer.disconnect();
  }, [contacts.hasNextPage, fetchNextPage]);

  function close() { setModal({ kind: 'closed' }); }

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-people me-2"></i>Contacts</h1>
        <Button
          size="sm"
          variant="primary"
          onClick={() => setModal({ kind: 'create' })}
        ><i className="bi bi-plus-lg me-1"></i>New</Button>
      </div>

      <div className="row g-2 mb-3">
        <div className="col-md-8">
          <InputGroup>
            <InputGroup.Text><i className="bi bi-search"></i></InputGroup.Text>
            <Form.Control
              aria-label="Search"
              placeholder="Search by name or email…"
              value={pendingQ}
              onChange={(e) => setPendingQ(e.target.value)}
            />
          </InputGroup>
        </div>
        <div className="col-md-4">
          <Typeahead
            id="contacts-company-filter"
            inputProps={{ 'aria-label': 'Company filter' }}
            options={companyOptions}
            labelKey="name"
            placeholder="All companies"
            isLoading={companies.isLoading}
            selected={companyOptions.filter((c) => c.id === companyId)}
            onChange={(picks) => setCompanyId((picks[0] as Company | undefined)?.id)}
            clearButton
          />
        </div>
      </div>

      {contacts.isLoading && <Spinner animation="border" />}
      {contacts.isError && <Alert variant="danger">{(contacts.error as Error).message}</Alert>}

      {contacts.data && (
        <Table hover responsive>
          <thead>
            <tr>
              <SortHeader column="firstName" label="Name" sortColumn={sortColumn} sortDir={sortDir} onClick={toggleSort} />
              <SortHeader column="email" label="Email" sortColumn={sortColumn} sortDir={sortDir} onClick={toggleSort} />
              <SortHeader column="company.name" label="Company" sortColumn={sortColumn} sortDir={sortDir} onClick={toggleSort} />
              <th className="text-end" style={{ width: 1 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={4} className="text-center text-muted">No contacts.</td></tr>
            )}
            {rows.map((c) => (
              <tr key={c.id}>
                <td>{c.firstName} {c.lastName}</td>
                <td>{c.email || '—'}</td>
                <td><Link to={`/companies/${c.companyId}`}>{companyName(c.companyId)}</Link></td>
                <td className="text-end text-nowrap">
                  <Button
                    size="sm"
                    variant="primary"
                    className="me-1"
                    onClick={() => setModal({ kind: 'edit', contact: c })}
                  ><i className="bi bi-pencil-square me-1"></i>Edit</Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setModal({ kind: 'delete', contact: c })}
                  ><i className="bi bi-trash me-1"></i>Delete</Button>
                </td>
              </tr>
            ))}
            {contacts.hasNextPage && (
              <tr ref={sentinelRef} data-testid="contacts-scroll-sentinel">
                <td colSpan={4} className="text-center text-muted py-3">
                  {contacts.isFetchingNextPage
                    ? <Spinner animation="border" size="sm" />
                    : 'Scroll for more…'}
                </td>
              </tr>
            )}
          </tbody>
        </Table>
      )}

      {modal.kind === 'create' && (
        <ContactFormModal mode="create" onClose={close} />
      )}
      {modal.kind === 'edit' && (
        <ContactFormModal mode="edit" contact={modal.contact} onClose={close} />
      )}
      {modal.kind === 'delete' && (
        <DeleteContactModal contact={modal.contact} onClose={close} />
      )}
    </Container>
  );
}

interface SortHeaderProps {
  column: SortColumn;
  label: string;
  sortColumn: SortColumn;
  sortDir: SortDir;
  onClick: (column: SortColumn) => void;
}

function SortHeader({ column, label, sortColumn, sortDir, onClick }: SortHeaderProps) {
  const active = sortColumn === column;
  return (
    <th aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        className="btn btn-link p-0 text-reset text-decoration-none fw-bold"
        onClick={() => onClick(column)}
      >
        {label}
        {active && <i className={`bi ms-1 ${sortDir === 'asc' ? 'bi-caret-up-fill' : 'bi-caret-down-fill'}`}></i>}
      </button>
    </th>
  );
}

interface FormModalProps {
  onClose: () => void;
}

type ContactFormModalProps =
  | (FormModalProps & { mode: 'create'; contact?: undefined })
  | (FormModalProps & { mode: 'edit'; contact: Contact });

interface CompanyFieldProps {
  field: Pick<ControllerRenderProps, 'value' | 'onChange' | 'onBlur'>;
  error: { message?: string } | undefined;
}

function CompanyField({ field, error }: CompanyFieldProps) {
  const companies = useQuery({
    queryKey: ['companies-lookup'],
    queryFn: () => listCompanies('', 0, 200),
  });
  const options = companies.data?.content ?? [];

  return (
    <Form.Group className="mb-3" controlId="contact-company">
      <Form.Label>Company</Form.Label>
      <Typeahead
        id="contact-company-typeahead"
        inputProps={{ id: 'contact-company' }}
        options={options}
        labelKey="name"
        placeholder="Search companies…"
        isInvalid={!!error}
        isLoading={companies.isLoading}
        selected={options.filter((c: Company) => c.id === field.value)}
        onChange={(picks) => field.onChange((picks[0] as Company | undefined)?.id ?? 0)}
        onBlur={field.onBlur}
      />
      {error && <div className="invalid-feedback d-block">{error.message}</div>}
    </Form.Group>
  );
}

function ContactFormModal(props: ContactFormModalProps) {
  const { mode, onClose } = props;
  const qc = useQueryClient();

  const { register, handleSubmit, control, formState: { errors } } = useForm<ContactInput, unknown, ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: mode === 'edit' ? {
      companyId: props.contact.companyId,
      firstName: props.contact.firstName,
      lastName: props.contact.lastName,
      email: props.contact.email,
    } : { companyId: 0, firstName: '', lastName: '', email: '' },
  });
  const company = useController({ control, name: 'companyId' });

  const mutation = useMutation({
    mutationFn: (values: ContactValues) => mode === 'edit'
      ? updateContact(props.contact.id, values)
      : createContact(values.companyId, {
          firstName: values.firstName,
          lastName: values.lastName,
          email: values.email,
        }),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['contacts'] });
      qc.invalidateQueries({ queryKey: ['company-contacts', saved.companyId] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <Modal.Header closeButton>
          <Modal.Title>
            <i className={`bi ${mode === 'edit' ? 'bi-pencil-square' : 'bi-plus-lg'} me-2`}></i>
            {mode === 'edit' ? 'Edit Contact' : 'New Contact'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <CompanyField field={company.field} error={errors.companyId} />
          <Form.Group className="mb-3" controlId="contact-first-name">
            <Form.Label>First name</Form.Label>
            <Form.Control
              autoFocus
              isInvalid={!!errors.firstName}
              {...register('firstName')}
            />
            <Form.Control.Feedback type="invalid">{errors.firstName?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" controlId="contact-last-name">
            <Form.Label>Last name</Form.Label>
            <Form.Control
              isInvalid={!!errors.lastName}
              {...register('lastName')}
            />
            <Form.Control.Feedback type="invalid">{errors.lastName?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group controlId="contact-email">
            <Form.Label>Email</Form.Label>
            <Form.Control
              type="email"
              isInvalid={!!errors.email}
              {...register('email')}
            />
            <Form.Control.Feedback type="invalid">{errors.email?.message}</Form.Control.Feedback>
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

function DeleteContactModal({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteContact(contact.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contacts'] });
      qc.invalidateQueries({ queryKey: ['company-contacts', contact.companyId] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="bi bi-trash me-2"></i>
          Delete Contact
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
        <p className="mb-0">
          Delete <strong>{contact.firstName} {contact.lastName}</strong>?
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
