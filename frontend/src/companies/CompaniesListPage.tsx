import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Container, Form, InputGroup, Modal, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createCompany, deleteCompany, listCompanies, updateCompany } from './api';
import type { Company, SortColumn, SortDir } from './api';

const companySchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
});
type CompanyValues = z.infer<typeof companySchema>;

const PAGE_SIZE = 20;

type ModalState =
  | { kind: 'closed' }
  | { kind: 'create' }
  | { kind: 'edit'; company: Company }
  | { kind: 'delete'; company: Company };

export default function CompaniesListPage() {
  const [pendingQ, setPendingQ] = useState('');
  const [q, setQ] = useState('');
  const [sortColumn] = useState<SortColumn>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [modal, setModal] = useState<ModalState>({ kind: 'closed' });
  const sentinelRef = useRef<HTMLTableRowElement | null>(null);

  function toggleSort() {
    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
  }

  useEffect(() => {
    const trimmed = pendingQ.trim();
    if (trimmed.length === 1) return;
    const id = setTimeout(() => setQ(trimmed), 300);
    return () => clearTimeout(id);
  }, [pendingQ]);

  const query = useInfiniteQuery({
    queryKey: ['companies', { q, sortColumn, sortDir }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listCompanies(q, pageParam, PAGE_SIZE, sortColumn, sortDir),
    getNextPageParam: (last) =>
      last.page.number + 1 < last.page.totalPages ? last.page.number + 1 : undefined,
  });

  const companies = useMemo(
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
        <h1 className="h3 mb-0"><i className="bi bi-buildings me-2"></i>Companies</h1>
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
              <SortHeader label="Name" sortDir={sortDir} onClick={toggleSort} />
              <th className="text-end" style={{ width: 1 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {companies.length === 0 && (
              <tr><td colSpan={2} className="text-center text-muted">No companies yet.</td></tr>
            )}
            {companies.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/companies/${c.id}`}>{c.name}</Link></td>
                <td className="text-end text-nowrap">
                  <Button
                    size="sm"
                    variant="primary"
                    className="me-1"
                    onClick={() => setModal({ kind: 'edit', company: c })}
                  ><i className="bi bi-pencil-square me-1"></i>Edit</Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setModal({ kind: 'delete', company: c })}
                  ><i className="bi bi-trash me-1"></i>Delete</Button>
                </td>
              </tr>
            ))}
            {query.hasNextPage && (
              <tr ref={sentinelRef} data-testid="companies-scroll-sentinel">
                <td colSpan={2} className="text-center text-muted py-3">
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
        <CompanyFormModal mode="create" onClose={close} />
      )}
      {modal.kind === 'edit' && (
        <CompanyFormModal mode="edit" company={modal.company} onClose={close} />
      )}
      {modal.kind === 'delete' && (
        <DeleteCompanyModal company={modal.company} onClose={close} />
      )}
    </Container>
  );
}

interface SortHeaderProps {
  label: string;
  sortDir: SortDir;
  onClick: () => void;
}

function SortHeader({ label, sortDir, onClick }: SortHeaderProps) {
  return (
    <th aria-sort={sortDir === 'asc' ? 'ascending' : 'descending'}>
      <button
        type="button"
        className="btn btn-link p-0 text-reset text-decoration-none fw-bold"
        onClick={onClick}
      >
        {label}
        <i className={`bi ms-1 ${sortDir === 'asc' ? 'bi-caret-up-fill' : 'bi-caret-down-fill'}`}></i>
      </button>
    </th>
  );
}

interface FormModalProps {
  onClose: () => void;
}

type CompanyFormModalProps =
  | (FormModalProps & { mode: 'create'; company?: undefined })
  | (FormModalProps & { mode: 'edit'; company: Company });

function CompanyFormModal(props: CompanyFormModalProps) {
  const { mode, onClose } = props;
  const qc = useQueryClient();
  const { register, handleSubmit, formState: { errors } } = useForm<CompanyValues>({
    resolver: zodResolver(companySchema),
    defaultValues: { name: mode === 'edit' ? props.company.name : '' },
  });

  const mutation = useMutation({
    mutationFn: (input: CompanyValues) =>
      mode === 'edit' ? updateCompany(props.company.id, input) : createCompany(input),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['companies'] });
      qc.invalidateQueries({ queryKey: ['company', saved.id] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <Modal.Header closeButton>
          <Modal.Title>
            <i className={`bi ${mode === 'edit' ? 'bi-pencil-square' : 'bi-plus-lg'} me-2`}></i>
            {mode === 'edit' ? 'Edit Company' : 'New Company'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Form.Group controlId="company-name">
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

function DeleteCompanyModal({ company, onClose }: { company: Company; onClose: () => void }) {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteCompany(company.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['companies'] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="bi bi-trash me-2"></i>
          Delete Company
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
        <p className="mb-0">
          Delete <strong>{company.name}</strong>? This will also delete all of its contacts.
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
