import { useEffect, useMemo } from 'react';
import { Alert, Button, Card, Col, Container, Form, Modal, Row, Spinner } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Typeahead } from 'react-bootstrap-typeahead';
import 'react-bootstrap-typeahead/css/Typeahead.css';
import { listCompanies } from '../companies/api';
import type { Company } from '../companies/api';
import { listContactsForCompany } from '../contacts/api';
import type { Contact } from '../contacts/api';
import { listTenantUsers } from '../users/api';
import type { TenantUser } from '../users/api';
import {
  createDeal,
  getDeal,
  listDealStages,
  updateDeal,
} from './api';
import type { DealCreateInput, DealUpdateInput } from './api';

const schema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  companyId: z.coerce.number().int().positive('Pick a company'),
  dealStageId: z.coerce.number().int().positive('Pick a stage'),
  ownerId: z.coerce.number().int().positive('Pick an owner'),
  amount: z.string().refine(
    (v) => v === '' || /^\d+(\.\d{1,2})?$/.test(v),
    'Amount must be a non-negative number',
  ),
  expectedCloseDate: z.string(),
  contactIds: z.array(z.coerce.number()),
});
type DealInput = z.input<typeof schema>;
type DealValues = z.output<typeof schema>;

interface DealFormProps {
  asModal?: boolean;
  onClose?: () => void;
  editId?: number;
}

export default function DealForm({ asModal = false, onClose, editId: editIdProp }: DealFormProps = {}) {
  const { id } = useParams<{ id: string }>();
  const editId = editIdProp ?? (id !== undefined ? Number(id) : undefined);
  const editing = editId !== undefined;
  const navigate = useNavigate();
  const qc = useQueryClient();

  const detail = useQuery({
    queryKey: ['deal', editId],
    queryFn: () => getDeal(editId!),
    enabled: editing,
  });

  const stagesQ = useQuery({ queryKey: ['deal-stages'], queryFn: listDealStages });
  const usersQ = useQuery({
    queryKey: ['tenant-users', '*'],
    queryFn: () => listTenantUsers('', 0, 200),
  });
  const companiesQ = useQuery({
    queryKey: ['companies', { q: '' }],
    queryFn: () => listCompanies('', 0, 200),
  });

  const { register, handleSubmit, reset, control, formState: { errors } } =
    useForm<DealInput, unknown, DealValues>({
      resolver: zodResolver(schema),
      defaultValues: {
        name: '',
        companyId: 0,
        dealStageId: 0,
        ownerId: 0,
        amount: '',
        expectedCloseDate: '',
        contactIds: [],
      },
    });

  const companyCtrl = useController({ control, name: 'companyId' });
  const ownerCtrl = useController({ control, name: 'ownerId' });
  const contactsCtrl = useController({ control, name: 'contactIds' });
  const watchedCompanyId = Number(companyCtrl.field.value);

  const selectedCompany = (companiesQ.data?.content ?? []).find((c) => c.id === watchedCompanyId);
  const selectedOwner = (usersQ.data?.content ?? []).find((u) => u.id === Number(ownerCtrl.field.value));
  const contactsQ = useQuery({
    queryKey: ['company-contacts', watchedCompanyId],
    queryFn: () => listContactsForCompany(watchedCompanyId),
    enabled: watchedCompanyId > 0,
  });

  useEffect(() => {
    if (detail.data) {
      reset({
        name: detail.data.name,
        companyId: detail.data.companyId,
        dealStageId: detail.data.dealStageId,
        ownerId: detail.data.ownerId,
        amount: detail.data.amount != null ? String(detail.data.amount) : '',
        expectedCloseDate: detail.data.expectedCloseDate ?? '',
        contactIds: detail.data.contactIds,
      });
    }
  }, [detail.data, reset]);

  const stages = useMemo(
    () => (stagesQ.data ?? []).slice().sort((a, b) => a.position - b.position),
    [stagesQ.data],
  );

  const mutation = useMutation({
    mutationFn: (values: DealValues) => {
      const payload: DealCreateInput | DealUpdateInput = {
        name: values.name,
        companyId: values.companyId,
        dealStageId: values.dealStageId,
        ownerId: values.ownerId,
        amount: values.amount === '' ? undefined : Number(values.amount),
        expectedCloseDate: values.expectedCloseDate || undefined,
        contactIds: values.contactIds,
      };
      return editing ? updateDeal(editId!, payload) : createDeal(payload);
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['deals'] });
      qc.invalidateQueries({ queryKey: ['deal', saved.id] });
      if (asModal) {
        onClose?.();
      } else {
        navigate(`/deals/${saved.id}`);
      }
    },
  });

  const isLoading = (editing && detail.isLoading) || stagesQ.isLoading || usersQ.isLoading || companiesQ.isLoading;

  if (isLoading) {
    const spinner = <Spinner animation="border" />;
    return asModal ? (
      <Modal show onHide={onClose!} centered>
        <Modal.Body className="text-center">{spinner}</Modal.Body>
      </Modal>
    ) : (
      <Container className="mt-4">{spinner}</Container>
    );
  }
  if (editing && detail.isError) {
    return <Container className="mt-4"><Alert variant="danger">{(detail.error as Error).message}</Alert></Container>;
  }

  const fields = (
    <>
      {mutation.isError && <Alert variant="danger">{(mutation.error as Error).message}</Alert>}
      <Form id="deal-form" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
                <Form.Group className="mb-3" controlId="deal-name">
                  <Form.Label>Name</Form.Label>
                  <Form.Control isInvalid={!!errors.name} {...register('name')} />
                  <Form.Control.Feedback type="invalid">{errors.name?.message}</Form.Control.Feedback>
                </Form.Group>

                <Row>
                  <Col md={6}>
                    <Form.Group className="mb-3" controlId="deal-company">
                      <Form.Label>Company</Form.Label>
                      <Typeahead
                        id="deal-company-typeahead"
                        inputProps={{ id: 'deal-company' }}
                        options={companiesQ.data!.content as Company[]}
                        labelKey="name"
                        placeholder="Search companies…"
                        clearButton
                        selected={selectedCompany ? [selectedCompany] : []}
                        onChange={(picks) => companyCtrl.field.onChange((picks[0] as Company | undefined)?.id ?? 0)}
                        onBlur={companyCtrl.field.onBlur}
                      />
                      {errors.companyId && (
                        <div className="invalid-feedback d-block">{errors.companyId.message}</div>
                      )}
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group className="mb-3" controlId="deal-stage">
                      <Form.Label>Stage</Form.Label>
                      <Form.Select isInvalid={!!errors.dealStageId} {...register('dealStageId')}>
                        <option value={0}>Select a stage…</option>
                        {stages.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </Form.Select>
                      <Form.Control.Feedback type="invalid">{errors.dealStageId?.message}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                </Row>

                <Row>
                  <Col md={4}>
                    <Form.Group className="mb-3" controlId="deal-owner">
                      <Form.Label>Owner</Form.Label>
                      <Typeahead
                        id="deal-owner-typeahead"
                        inputProps={{ id: 'deal-owner' }}
                        options={usersQ.data!.content as TenantUser[]}
                        labelKey={(u) => {
                          const tu = u as TenantUser;
                          const name = [tu.firstName, tu.lastName].filter(Boolean).join(' ');
                          return name ? `${name} <${tu.email}>` : tu.email;
                        }}
                        placeholder="Search users…"
                        clearButton
                        selected={selectedOwner ? [selectedOwner] : []}
                        onChange={(picks) => ownerCtrl.field.onChange((picks[0] as TenantUser | undefined)?.id ?? 0)}
                        onBlur={ownerCtrl.field.onBlur}
                      />
                      {errors.ownerId && (
                        <div className="invalid-feedback d-block">{errors.ownerId.message}</div>
                      )}
                    </Form.Group>
                  </Col>
                  <Col md={4}>
                    <Form.Group className="mb-3" controlId="deal-amount">
                      <Form.Label>Amount (USD)</Form.Label>
                      <Form.Control
                        type="text"
                        inputMode="decimal"
                        isInvalid={!!errors.amount}
                        {...register('amount')}
                      />
                      <Form.Control.Feedback type="invalid">{errors.amount?.message}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                  <Col md={4}>
                    <Form.Group className="mb-3" controlId="deal-close">
                      <Form.Label>Expected close</Form.Label>
                      <Form.Control type="date" {...register('expectedCloseDate')} />
                    </Form.Group>
                  </Col>
                </Row>

                <Form.Group className="mb-3" controlId="deal-contacts">
                  <Form.Label>Contacts</Form.Label>
                  <Typeahead
                    id="deal-contacts-typeahead"
                    inputProps={{ id: 'deal-contacts' }}
                    multiple
                    options={(contactsQ.data?.content ?? []) as Contact[]}
                    labelKey={(c) => {
                      const ct = c as Contact;
                      return [ct.firstName, ct.lastName].filter(Boolean).join(' ');
                    }}
                    placeholder={watchedCompanyId <= 0 ? 'Pick a company first…' : 'Search contacts…'}
                    isLoading={contactsQ.isLoading}
                    disabled={watchedCompanyId <= 0}
                    selected={(contactsQ.data?.content ?? []).filter((c) =>
                      (contactsCtrl.field.value as number[]).includes(c.id),
                    )}
                    onChange={(picks) => contactsCtrl.field.onChange((picks as Contact[]).map((c) => c.id))}
                    onBlur={contactsCtrl.field.onBlur}
                  />
                </Form.Group>

      </Form>
    </>
  );

  const title = (
    <>
      <i className={`bi ${editing ? 'bi-pencil-square' : 'bi-cash-coin'} me-2`}></i>
      {editing ? 'Edit deal' : 'New deal'}
    </>
  );

  if (asModal) {
    return (
      <Modal show onHide={onClose!} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title>{title}</Modal.Title>
        </Modal.Header>
        <Modal.Body>{fields}</Modal.Body>
        <Modal.Footer>
          <Button size="sm" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            <i className="bi bi-x-lg me-1"></i>Cancel
          </Button>
          <Button size="sm" type="submit" form="deal-form" disabled={mutation.isPending}>
            <i className="bi bi-check-lg me-1"></i>
            {mutation.isPending ? 'Saving…' : 'Save'}
          </Button>
        </Modal.Footer>
      </Modal>
    );
  }

  return (
    <Container className="mt-4">
      <Row className="justify-content-center">
        <Col md={10} lg={8}>
          <Card>
            <Card.Body>
              <h2 className="mb-3">{title}</h2>
              {fields}
              <div className="d-flex gap-2">
                <Button size="sm" type="submit" form="deal-form" disabled={mutation.isPending}>
                  <i className="bi bi-check-lg me-1"></i>
                  {mutation.isPending ? 'Saving…' : 'Save'}
                </Button>
                <Link
                  to={editing ? `/deals/${editId}` : '/deals'}
                  className="btn btn-sm btn-secondary"
                ><i className="bi bi-x-lg me-1"></i>Cancel</Link>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
