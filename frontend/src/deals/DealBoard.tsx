import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Container, Modal, Spinner } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import DealForm from './DealForm';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  DragOverlay,
  useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  archiveDeal,
  listBoardDeals,
  listDealStages,
  moveDeal,
} from './api';
import type { Deal, DealStage } from './api';
import { collisionDetection, computeDragMove, layout } from './dragLayout';

function formatAmount(n: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
}

export default function DealBoard() {
  const qc = useQueryClient();
  const [activeDeal, setActiveDeal] = useState<Deal | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Deal | null>(null);

  const stagesQuery = useQuery({ queryKey: ['deal-stages'], queryFn: listDealStages });
  const dealsQuery = useQuery({ queryKey: ['deals', 'board'], queryFn: listBoardDeals });

  const stages = useMemo(
    () => (stagesQuery.data ?? []).slice().sort((a, b) => a.position - b.position),
    [stagesQuery.data],
  );
  const deals = dealsQuery.data ?? [];
  const board = useMemo(() => layout(deals, stages), [deals, stages]);

  const move = useMutation({
    mutationFn: (vars: { id: number; dealStageId: number; position: number }) =>
      moveDeal(vars.id, { dealStageId: vars.dealStageId, position: vars.position }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['deals'] }),
  });

  const archive = useMutation({
    mutationFn: (id: number) => archiveDeal(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['deals'] });
      setArchiveTarget(null);
    },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragStart(e: DragStartEvent) {
    const id = Number(e.active.id);
    const d = deals.find((x) => x.id === id);
    if (d) setActiveDeal(d);
  }

  function onDragEnd(e: DragEndEvent) {
    setActiveDeal(null);
    const result = computeDragMove(e.active, e.over, board, deals);
    if (!result) return;
    qc.setQueryData<Deal[]>(['deals', 'board'], result.newDeals);
    move.mutate({ id: result.dealId, dealStageId: result.toStageId, position: result.toIndex });
  }

  const isLoading = stagesQuery.isLoading || dealsQuery.isLoading;
  const isError = stagesQuery.isError || dealsQuery.isError || move.isError;
  const errorMessage = (stagesQuery.error ?? dealsQuery.error ?? move.error) as Error | undefined;

  return (
    <Container className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0"><i className="bi bi-kanban me-2"></i>Deal Board</h1>
        <div>
          <Link to="/deals/list" className="btn btn-sm btn-secondary me-2">
            <i className="bi bi-list-ul me-1"></i>List view
          </Link>
          <Link to="/deals/archived" className="btn btn-sm btn-secondary me-2">
            <i className="bi bi-archive me-1"></i>Archived
          </Link>
          <Button size="sm" variant="primary" onClick={() => setShowNewModal(true)}>
            <i className="bi bi-plus-lg me-1"></i>New
          </Button>
        </div>
      </div>

      {isLoading && <Spinner animation="border" />}
      {isError && errorMessage && <Alert variant="danger">{errorMessage.message}</Alert>}

      {!isLoading && !isError && (
        <DndContext sensors={sensors} collisionDetection={collisionDetection} onDragStart={onDragStart} onDragEnd={onDragEnd}>
          <div className="d-flex gap-3 pb-3" data-testid="deal-board">
            {stages.map((stage) => {
              const cards = board.byStage.get(stage.id)!;
              return (
                <BoardColumn
                  key={stage.id}
                  stage={stage}
                  deals={cards}
                  onArchive={(d) => setArchiveTarget(d)}
                />
              );
            })}
          </div>
          <DragOverlay>
            {activeDeal ? <DealCardPresentation deal={activeDeal} dragging /> : null}
          </DragOverlay>
        </DndContext>
      )}

      {showNewModal && <DealForm asModal onClose={() => setShowNewModal(false)} />}

      {archiveTarget && (
        <Modal show onHide={() => setArchiveTarget(null)} centered>
          <Modal.Header closeButton>
            <Modal.Title><i className="bi bi-archive me-2"></i>Archive deal</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {archive.isError && <Alert variant="danger">{(archive.error as Error).message}</Alert>}
            <p className="mb-0">Archive <strong>{archiveTarget.name}</strong>?</p>
          </Modal.Body>
          <Modal.Footer>
            <Button size="sm" variant="secondary" onClick={() => setArchiveTarget(null)} disabled={archive.isPending}>
              <i className="bi bi-x-lg me-1"></i>Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={() => archive.mutate(archiveTarget.id)} disabled={archive.isPending}>
              <i className="bi bi-archive me-1"></i>{archive.isPending ? 'Archiving…' : 'Archive'}
            </Button>
          </Modal.Footer>
        </Modal>
      )}
    </Container>
  );
}

function BoardColumn({ stage, deals, onArchive }: { stage: DealStage; deals: Deal[]; onArchive: (d: Deal) => void }) {
  const dealIds = deals.map((d) => d.id);
  const { setNodeRef, isOver } = useDroppable({ id: `stage-${stage.id}` });
  return (
    <div
      className="card flex-fill"
      style={{ minWidth: 0 }}
      data-testid={`column-${stage.id}`}
      data-stage-id={stage.id}
    >
      <div className="card-header d-flex justify-content-between align-items-center">
        <strong>{stage.name}</strong>
        <Badge bg="secondary">{deals.length}</Badge>
      </div>
      <SortableContext id={`stage-${stage.id}`} items={dealIds} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`card-body p-2 d-flex flex-column gap-2${isOver ? ' bg-body-tertiary' : ''}`}
          style={{ minHeight: 80 }}
        >
          {deals.length === 0 && (
            <p className="text-center text-muted small mb-0 py-3">Drop deals here</p>
          )}
          {deals.map((d) => (
            <SortableDealCard key={d.id} deal={d} canArchive={stage.closed} onArchive={onArchive} />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

function SortableDealCard({ deal, canArchive, onArchive }: { deal: Deal; canArchive: boolean; onArchive: (d: Deal) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} data-testid={`deal-${deal.id}`}>
      <DealCardPresentation deal={deal} canArchive={canArchive} onArchive={onArchive} />
    </div>
  );
}

function DealCardPresentation({
  deal, dragging, canArchive, onArchive,
}: {
  deal: Deal;
  dragging?: boolean;
  canArchive?: boolean;
  onArchive?: (d: Deal) => void;
}) {
  return (
    <div className={`card ${dragging ? 'shadow' : ''}`}>
      <div className="card-body p-2">
        <div className="d-flex justify-content-between align-items-start">
          <Link to={`/deals/${deal.id}`} className="text-decoration-none flex-grow-1">
            <div className="fw-semibold small">{deal.name}</div>
          </Link>
          {canArchive && onArchive && (
            <Button
              size="sm"
              variant="link"
              className="p-0 ms-2 text-muted"
              title="Archive"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onArchive(deal); }}
            ><i className="bi bi-archive"></i></Button>
          )}
        </div>
        {deal.amount != null && (
          <div className="small text-muted">{formatAmount(deal.amount)}</div>
        )}
        {deal.expectedCloseDate && (
          <div className="small text-muted"><i className="bi bi-calendar3 me-1"></i>{deal.expectedCloseDate}</div>
        )}
      </div>
    </div>
  );
}
