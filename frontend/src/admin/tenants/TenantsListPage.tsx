import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Container, Form, InputGroup, Modal, Spinner, Table } from 'react-bootstrap';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createTenant, deleteTenant, listTenants, updateTenant } from './api';
import type { SortColumn, SortDir, Tenant } from './api';

const tenantSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
});
type TenantValues = z.infer<typeof tenantSchema>;

const PAGE_SIZE = 20;

type ModalState =
  | { kind: 'closed' }
  | { kind: 'create' }
  | { kind: 'edit'; tenant: Tenant }
  | { kind: 'delete'; tenant: Tenant };

export default function TenantsListPage() {
  const [pendingQ, setPendingQ] = useState('');
  const [q, setQ] = useState('');
  const [sortColumn, setSortColumn] = useState<SortColumn>('name');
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

  const query = useInfiniteQuery({
    queryKey: ['tenants', { q, sortColumn, sortDir }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listTenants(q, pageParam, PAGE_SIZE, sortColumn, sortDir),
    getNextPageParam: (last) =>
      last.page.number + 1 < last.page.totalPages ? last.page.number + 1 : undefined,
  });

  const tenants = useMemo(
    () => query.data?.pages.flatMap((p) => p.content) ?? [],
    [query.data],
  );

  const fetchNextPage = query.fetchNextPage;
  useEffect(() => {
    if (!query.hasNextPage) return;
    let inflight = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      if (inflight) return;
      inflight = true;
      fetchNextPage().finally(() => { inflight = false; });
    });
    observer.observe(sentinelRef.current!);
    return () => observer.disconnect();
  }, [query.hasNextPage, fetchNextPage]);

  function close() { setModal({ kind: 'closed' }); }

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-buildings me-2"></i>Tenants</h1>
        <Button
          size="sm"
          variant="primary"
          onClick={() => setModal({ kind: 'create' })}
        ><i className="bi bi-plus-lg me-1"></i>New</Button>
      </div>

      <InputGroup className="mb-3">
        <InputGroup.Text><i className="bi bi-search"></i></InputGroup.Text>
        <Form.Control
          aria-label="Search"
          placeholder="Search by name…"
          value={pendingQ}
          onChange={(e) => setPendingQ(e.target.value)}
        />
      </InputGroup>

      {query.isLoading && <Spinner animation="border" />}
      {query.isError && <Alert variant="danger">{(query.error as Error).message}</Alert>}

      {query.data && (
        <Table hover responsive>
          <thead>
            <tr>
              <SortHeader column="name" label="Name" sortColumn={sortColumn} sortDir={sortDir} onClick={toggleSort} />
              <SortHeader column="userCount" label="Users" sortColumn={sortColumn} sortDir={sortDir} onClick={toggleSort} />
              <SortHeader column="contactCount" label="Contacts" sortColumn={sortColumn} sortDir={sortDir} onClick={toggleSort} />
              <SortHeader column="companyCount" label="Companies" sortColumn={sortColumn} sortDir={sortDir} onClick={toggleSort} />
              <th className="text-end" style={{ width: 1 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {tenants.length === 0 && (
              <tr><td colSpan={5} className="text-center text-muted">No tenants yet.</td></tr>
            )}
            {tenants.map((t) => (
              <tr key={t.id}>
                <td>{t.name}</td>
                <td>{t.userCount}</td>
                <td>{t.contactCount}</td>
                <td>{t.companyCount}</td>
                <td className="text-end text-nowrap">
                  <Button
                    size="sm"
                    variant="primary"
                    className="me-1"
                    onClick={() => setModal({ kind: 'edit', tenant: t })}
                  ><i className="bi bi-pencil-square me-1"></i>Edit</Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setModal({ kind: 'delete', tenant: t })}
                  ><i className="bi bi-trash me-1"></i>Delete</Button>
                </td>
              </tr>
            ))}
            {query.hasNextPage && (
              <tr ref={sentinelRef} data-testid="tenants-scroll-sentinel">
                <td colSpan={5} className="text-center text-muted py-3">
                  {query.isFetchingNextPage
                    ? <Spinner animation="border" size="sm" />
                    : 'Scroll for more…'}
                </td>
              </tr>
            )}
          </tbody>
        </Table>
      )}

      {modal.kind === 'create' && (
        <TenantFormModal mode="create" onClose={close} />
      )}
      {modal.kind === 'edit' && (
        <TenantFormModal mode="edit" tenant={modal.tenant} onClose={close} />
      )}
      {modal.kind === 'delete' && (
        <DeleteTenantModal tenant={modal.tenant} onClose={close} />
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

type TenantFormModalProps =
  | (FormModalProps & { mode: 'create'; tenant?: undefined })
  | (FormModalProps & { mode: 'edit'; tenant: Tenant });

function TenantFormModal(props: TenantFormModalProps) {
  const { mode, onClose } = props;
  const qc = useQueryClient();
  const { register, handleSubmit, formState: { errors } } = useForm<TenantValues>({
    resolver: zodResolver(tenantSchema),
    defaultValues: { name: mode === 'edit' ? props.tenant.name : '' },
  });

  const mutation = useMutation({
    mutationFn: (input: TenantValues) =>
      mode === 'edit' ? updateTenant(props.tenant.id, input) : createTenant(input),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      qc.invalidateQueries({ queryKey: ['tenant', saved.id] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <Modal.Header closeButton>
          <Modal.Title>
            <i className={`bi ${mode === 'edit' ? 'bi-pencil-square' : 'bi-plus-lg'} me-2`}></i>
            {mode === 'edit' ? 'Edit Tenant' : 'New Tenant'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Form.Group controlId="tenant-name">
            <Form.Label>Name</Form.Label>
            <Form.Control
              autoFocus
              isInvalid={!!errors.name}
              {...register('name')}
            />
            <Form.Control.Feedback type="invalid">{errors.name?.message}</Form.Control.Feedback>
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

function DeleteTenantModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteTenant(tenant.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="bi bi-trash me-2"></i>
          Delete Tenant
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
        <p className="mb-0">
          Delete <strong>{tenant.name}</strong>? This will delete all of its users, companies,
          contacts, and forms.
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
