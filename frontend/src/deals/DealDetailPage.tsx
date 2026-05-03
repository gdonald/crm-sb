import { useState } from 'react';
import { Alert, Badge, Button, Card, Col, Container, ListGroup, Modal, Row, Spinner } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { archiveDeal, deleteDeal, getDeal, listDealStages, unarchiveDeal } from './api';
import DealForm from './DealForm';
import { getCompany } from '../companies/api';
import { getContact } from '../contacts/api';

export default function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const dealId = Number(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  const dealQ = useQuery({ queryKey: ['deal', dealId], queryFn: () => getDeal(dealId) });
  const stagesQ = useQuery({ queryKey: ['deal-stages'], queryFn: listDealStages });

  const companyQ = useQuery({
    queryKey: ['company', dealQ.data?.companyId],
    queryFn: () => getCompany(dealQ.data!.companyId),
    enabled: !!dealQ.data?.companyId,
  });

  const contactQueries = useQueries({
    queries: (dealQ.data?.contactIds ?? []).map((cid) => ({
      queryKey: ['contact', cid],
      queryFn: () => getContact(cid),
    })),
  });

  const stage = stagesQ.data?.find((s) => s.id === dealQ.data?.dealStageId);
  const canArchive = !!stage?.closed && !dealQ.data?.archivedAt;
  const isArchived = !!dealQ.data?.archivedAt;

  const archive = useMutation({
    mutationFn: () => archiveDeal(dealId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['deals'] });
      qc.invalidateQueries({ queryKey: ['deal', dealId] });
      setShowArchiveConfirm(false);
    },
  });

  const unarchive = useMutation({
    mutationFn: () => unarchiveDeal(dealId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['deals'] });
      qc.invalidateQueries({ queryKey: ['deal', dealId] });
    },
  });

  const del = useMutation({
    mutationFn: () => deleteDeal(dealId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['deals'] });
      navigate('/deals');
    },
  });

  if (dealQ.isError) return <Container className="mt-4"><Alert variant="danger">{(dealQ.error as Error).message}</Alert></Container>;
  if (!dealQ.data) return <Container className="mt-4"><Spinner animation="border" /></Container>;

  const d = dealQ.data;

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-start mb-3">
        <div>
          <h1 className="h3 mb-1"><i className="bi bi-cash-coin me-2"></i>{d.name}</h1>
          <div>
            <Badge bg="info" className="me-2">{d.dealStageName}</Badge>
            {isArchived && <Badge bg="secondary">Archived</Badge>}
          </div>
        </div>
        <div>
          <Button size="sm" variant="primary" className="me-2" onClick={() => setShowEditModal(true)}>
            <i className="bi bi-pencil-square me-1"></i>Edit
          </Button>
          {canArchive && (
            <Button size="sm" variant="secondary" className="me-2" onClick={() => setShowArchiveConfirm(true)}>
              <i className="bi bi-archive me-1"></i>Archive
            </Button>
          )}
          {isArchived && (
            <Button size="sm" variant="secondary" className="me-2" onClick={() => unarchive.mutate()} disabled={unarchive.isPending}>
              <i className="bi bi-arrow-up-circle me-1"></i>{unarchive.isPending ? 'Unarchiving…' : 'Unarchive'}
            </Button>
          )}
          <Button size="sm" variant="danger" onClick={() => {
            if (window.confirm(`Delete "${d.name}"?`)) del.mutate();
          }}>
            <i className="bi bi-trash me-1"></i>Delete
          </Button>
        </div>
      </div>

      {(archive.isError || unarchive.isError || del.isError) && (
        <Alert variant="danger">
          {((archive.error ?? unarchive.error ?? del.error) as Error).message}
        </Alert>
      )}

      <Row>
        <Col md={6}>
          <Card className="mb-3">
            <Card.Body>
              <h2 className="h6">Details</h2>
              <dl className="row mb-0">
                <dt className="col-sm-4">Company</dt>
                <dd className="col-sm-8">
                  {companyQ.data
                    ? <Link to={`/companies/${companyQ.data.id}`}>{companyQ.data.name}</Link>
                    : '—'}
                </dd>
                <dt className="col-sm-4">Amount</dt>
                <dd className="col-sm-8">{d.amount != null
                  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(d.amount)
                  : '—'}</dd>
                <dt className="col-sm-4">Expected close</dt>
                <dd className="col-sm-8">{d.expectedCloseDate ?? '—'}</dd>
              </dl>
            </Card.Body>
          </Card>
        </Col>
        <Col md={6}>
          <Card className="mb-3">
            <Card.Body>
              <h2 className="h6">Contacts</h2>
              {(d.contactIds.length === 0) ? (
                <p className="text-muted mb-0">No contacts linked.</p>
              ) : (
                <ListGroup variant="flush">
                  {contactQueries.map((q, i) => {
                    const cid = d.contactIds[i];
                    if (q.isLoading) return <ListGroup.Item key={cid}><Spinner animation="border" size="sm" /></ListGroup.Item>;
                    if (!q.data) return <ListGroup.Item key={cid} className="text-muted">Contact #{cid} unavailable</ListGroup.Item>;
                    return (
                      <ListGroup.Item key={cid}>
                        {[q.data.firstName, q.data.lastName].filter(Boolean).join(' ')}
                      </ListGroup.Item>
                    );
                  })}
                </ListGroup>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {showEditModal && (
        <DealForm asModal editId={d.id} onClose={() => setShowEditModal(false)} />
      )}

      {showArchiveConfirm && (
        <Modal show onHide={() => setShowArchiveConfirm(false)} centered>
          <Modal.Header closeButton>
            <Modal.Title><i className="bi bi-archive me-2"></i>Archive deal</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {archive.isError && <Alert variant="danger">{(archive.error as Error).message}</Alert>}
            <p className="mb-0">Archive <strong>{d.name}</strong>?</p>
          </Modal.Body>
          <Modal.Footer>
            <Button size="sm" variant="secondary" onClick={() => setShowArchiveConfirm(false)} disabled={archive.isPending}>
              <i className="bi bi-x-lg me-1"></i>Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={() => archive.mutate()} disabled={archive.isPending}>
              <i className="bi bi-archive me-1"></i>{archive.isPending ? 'Archiving…' : 'Archive'}
            </Button>
          </Modal.Footer>
        </Modal>
      )}
    </Container>
  );
}
