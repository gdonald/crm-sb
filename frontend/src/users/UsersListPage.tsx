import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Col, Container, Form, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../auth/AuthContext';
import { createTenantUser, deleteTenantUser, listTenantUsers, updateTenantUser } from './api';
import type { SortDir, TenantUser } from './api';

const createSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(255),
  lastName: z.string().min(1, 'Last name is required').max(255),
  email: z.email('Enter a valid email').max(255),
  password: z.string().min(8, 'At least 8 characters').max(255),
  passwordConfirm: z.string(),
}).refine((v) => v.password === v.passwordConfirm, {
  message: 'Passwords do not match',
  path: ['passwordConfirm'],
});
const updateSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(255),
  lastName: z.string().min(1, 'Last name is required').max(255),
  email: z.email('Enter a valid email').max(255),
  password: z.string().max(255).refine(
    (v) => v === '' || v.length >= 8,
    { message: 'At least 8 characters (or leave blank to keep)' },
  ),
  passwordConfirm: z.string(),
}).refine((v) => v.password === v.passwordConfirm, {
  message: 'Passwords do not match',
  path: ['passwordConfirm'],
});

type CreateInput = z.input<typeof createSchema>;
type CreateValues = z.output<typeof createSchema>;
type UpdateInput = z.input<typeof updateSchema>;
type UpdateValues = z.output<typeof updateSchema>;

const PAGE_SIZE = 20;

type ModalState =
  | { kind: 'closed' }
  | { kind: 'create' }
  | { kind: 'edit'; user: TenantUser }
  | { kind: 'delete'; user: TenantUser };

export default function UsersListPage() {
  const { session } = useAuth();
  const [pendingQ, setPendingQ] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortDir>('asc');
  const [modal, setModal] = useState<ModalState>({ kind: 'closed' });
  const sentinelRef = useRef<HTMLTableRowElement | null>(null);

  useEffect(() => {
    const trimmed = pendingQ.trim();
    if (trimmed.length === 1) return;
    const id = setTimeout(() => setQ(trimmed), 300);
    return () => clearTimeout(id);
  }, [pendingQ]);

  const query = useInfiniteQuery({
    queryKey: ['tenant-users', { q, sort }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listTenantUsers(q, pageParam, PAGE_SIZE, sort),
    getNextPageParam: (last) =>
      last.page.number + 1 < last.page.totalPages ? last.page.number + 1 : undefined,
  });

  const users = useMemo(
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

  const currentUserId = session?.userId;

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-people me-2"></i>Users</h1>
        <Button
          size="sm"
          variant="primary"
          onClick={() => setModal({ kind: 'create' })}
        ><i className="bi bi-plus-lg me-1"></i>New</Button>
      </div>

      <Form.Control
        aria-label="Search"
        placeholder="Search by email…"
        value={pendingQ}
        onChange={(e) => setPendingQ(e.target.value)}
        className="mb-3"
      />

      {query.isLoading && <Spinner animation="border" />}
      {query.isError && <Alert variant="danger">{(query.error as Error).message}</Alert>}

      {query.data && (
        <Table hover responsive>
          <thead>
            <tr>
              <th>Name</th>
              <th aria-sort={sort === 'asc' ? 'ascending' : 'descending'}>
                <button
                  type="button"
                  className="btn btn-link p-0 text-reset text-decoration-none fw-bold"
                  onClick={() => setSort((s) => (s === 'asc' ? 'desc' : 'asc'))}
                >
                  Email
                  <i className={`bi ms-1 ${sort === 'asc' ? 'bi-caret-up-fill' : 'bi-caret-down-fill'}`}></i>
                </button>
              </th>
              <th className="text-end" style={{ width: 1 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr><td colSpan={3} className="text-center text-muted">No users yet.</td></tr>
            )}
            {users.map((u) => (
              <tr key={u.id}>
                <td>{[u.firstName, u.lastName].filter(Boolean).join(' ')}</td>
                <td>{u.email}</td>
                <td className="text-end text-nowrap">
                  <Button
                    size="sm"
                    variant="primary"
                    className="me-1"
                    onClick={() => setModal({ kind: 'edit', user: u })}
                  ><i className="bi bi-pencil-square me-1"></i>Edit</Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={u.id === currentUserId}
                    onClick={() => setModal({ kind: 'delete', user: u })}
                  ><i className="bi bi-trash me-1"></i>Delete</Button>
                </td>
              </tr>
            ))}
            {query.hasNextPage && (
              <tr ref={sentinelRef} data-testid="tenant-users-scroll-sentinel">
                <td colSpan={3} className="text-center text-muted py-3">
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
        <UserCreateModal onClose={close} />
      )}
      {modal.kind === 'edit' && (
        <UserEditModal user={modal.user} onClose={close} />
      )}
      {modal.kind === 'delete' && (
        <DeleteUserModal user={modal.user} onClose={close} />
      )}
    </Container>
  );
}

function UserCreateModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { register, handleSubmit, formState: { errors } } = useForm<CreateInput, unknown, CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { firstName: '', lastName: '', email: '', password: '', passwordConfirm: '' },
  });

  const mutation = useMutation({
    mutationFn: (input: CreateValues) => createTenantUser({
      email: input.email, password: input.password,
      firstName: input.firstName, lastName: input.lastName,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenant-users'] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <Modal.Header closeButton>
          <Modal.Title>
            <i className="bi bi-plus-lg me-2"></i>New User
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Row>
            <Form.Group as={Col} sm={6} className="mb-3" controlId="tenant-user-first-name">
              <Form.Label>First name</Form.Label>
              <Form.Control isInvalid={!!errors.firstName} {...register('firstName')} />
              <Form.Control.Feedback type="invalid">{errors.firstName?.message}</Form.Control.Feedback>
            </Form.Group>
            <Form.Group as={Col} sm={6} className="mb-3" controlId="tenant-user-last-name">
              <Form.Label>Last name</Form.Label>
              <Form.Control isInvalid={!!errors.lastName} {...register('lastName')} />
              <Form.Control.Feedback type="invalid">{errors.lastName?.message}</Form.Control.Feedback>
            </Form.Group>
          </Row>
          <Form.Group className="mb-3" controlId="tenant-user-email">
            <Form.Label>Email</Form.Label>
            <Form.Control
              type="email"
              isInvalid={!!errors.email}
              {...register('email')}
            />
            <Form.Control.Feedback type="invalid">{errors.email?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" controlId="tenant-user-password">
            <Form.Label>Password</Form.Label>
            <Form.Control
              type="password"
              isInvalid={!!errors.password}
              {...register('password')}
            />
            <Form.Control.Feedback type="invalid">{errors.password?.message}</Form.Control.Feedback>
            <Form.Text className="text-muted">At least 8 characters.</Form.Text>
          </Form.Group>
          <Form.Group className="mb-3" controlId="tenant-user-password-confirm">
            <Form.Label>Confirm password</Form.Label>
            <Form.Control
              type="password"
              isInvalid={!!errors.passwordConfirm}
              {...register('passwordConfirm')}
            />
            <Form.Control.Feedback type="invalid">{errors.passwordConfirm?.message}</Form.Control.Feedback>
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

function UserEditModal({ user, onClose }: { user: TenantUser; onClose: () => void }) {
  const qc = useQueryClient();
  const { register, handleSubmit, formState: { errors } } = useForm<UpdateInput, unknown, UpdateValues>({
    resolver: zodResolver(updateSchema),
    defaultValues: {
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      password: '',
      passwordConfirm: '',
    },
  });

  const mutation = useMutation({
    mutationFn: (input: UpdateValues) => updateTenantUser(user.id, {
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      ...(input.password ? { password: input.password } : {}),
    }),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['tenant-users'] });
      qc.invalidateQueries({ queryKey: ['tenant-user', saved.id] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <Modal.Header closeButton>
          <Modal.Title>
            <i className="bi bi-pencil-square me-2"></i>Edit User
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
          <Row>
            <Form.Group as={Col} sm={6} className="mb-3" controlId="tenant-user-first-name">
              <Form.Label>First name</Form.Label>
              <Form.Control isInvalid={!!errors.firstName} {...register('firstName')} />
              <Form.Control.Feedback type="invalid">{errors.firstName?.message}</Form.Control.Feedback>
            </Form.Group>
            <Form.Group as={Col} sm={6} className="mb-3" controlId="tenant-user-last-name">
              <Form.Label>Last name</Form.Label>
              <Form.Control isInvalid={!!errors.lastName} {...register('lastName')} />
              <Form.Control.Feedback type="invalid">{errors.lastName?.message}</Form.Control.Feedback>
            </Form.Group>
          </Row>
          <Form.Group className="mb-3" controlId="tenant-user-email">
            <Form.Label>Email</Form.Label>
            <Form.Control
              type="email"
              isInvalid={!!errors.email}
              {...register('email')}
            />
            <Form.Control.Feedback type="invalid">{errors.email?.message}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" controlId="tenant-user-password">
            <Form.Label>Password</Form.Label>
            <Form.Control
              type="password"
              isInvalid={!!errors.password}
              {...register('password')}
            />
            <Form.Control.Feedback type="invalid">{errors.password?.message}</Form.Control.Feedback>
            <Form.Text className="text-muted">Leave blank to keep the existing password.</Form.Text>
          </Form.Group>
          <Form.Group className="mb-3" controlId="tenant-user-password-confirm">
            <Form.Label>Confirm password</Form.Label>
            <Form.Control
              type="password"
              isInvalid={!!errors.passwordConfirm}
              {...register('passwordConfirm')}
            />
            <Form.Control.Feedback type="invalid">{errors.passwordConfirm?.message}</Form.Control.Feedback>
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

function DeleteUserModal({ user, onClose }: { user: TenantUser; onClose: () => void }) {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteTenantUser(user.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenant-users'] });
      onClose();
    },
  });

  return (
    <Modal show onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="bi bi-trash me-2"></i>
          Delete User
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
        <p className="mb-0">
          Delete <strong>{user.email}</strong>? This cannot be undone.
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
