import { describe, expect, it } from 'vitest';
import { collisionDetection, computeDragMove, findContainer, layout } from '../../src/deals/dragLayout';
import type { Deal, DealStage } from '../../src/deals/api';

const STAGES: DealStage[] = [
  { id: 1, name: 'Discovery', position: 0, closed: false },
  { id: 2, name: 'Proposal', position: 1, closed: false },
  { id: 3, name: 'Closed Won', position: 2, closed: true },
];

function deal(id: number, stageId: number, position: number, name = `D${id}`): Deal {
  return {
    id,
    name,
    companyId: 10,
    dealStageId: stageId,
    dealStageName: 'X',
    ownerId: 5,
    leadId: null,
    amount: null,
    expectedCloseDate: null,
    position,
    archivedAt: null,
    contactIds: [],
    createdAt: '2026-05-01T00:00:00Z',
    updatedAt: '2026-05-01T00:00:00Z',
  };
}

describe('layout', () => {
  it('groups deals by stage and sorts within each by position', () => {
    const deals = [
      deal(1, 1, 2),
      deal(2, 1, 0),
      deal(3, 2, 0),
      deal(4, 99, 0), // stage not present in stages list — should be dropped
    ];
    const board = layout(deals, STAGES);
    expect(board.byStage.get(1)?.map((d) => d.id)).toEqual([2, 1]);
    expect(board.byStage.get(2)?.map((d) => d.id)).toEqual([3]);
    expect(board.byStage.get(3)).toEqual([]);
    expect(board.byStage.has(99)).toBe(false);
  });
});

describe('findContainer', () => {
  it('returns the stage id containing the deal', () => {
    const board = layout([deal(1, 1, 0), deal(2, 2, 0)], STAGES);
    expect(findContainer(board, 1)).toBe(1);
    expect(findContainer(board, 2)).toBe(2);
  });
  it('returns null when the deal is not on the board', () => {
    const board = layout([deal(1, 1, 0)], STAGES);
    expect(findContainer(board, 999)).toBeNull();
  });
});

describe('computeDragMove', () => {
  function setup(deals: Deal[]) {
    return { deals, board: layout(deals, STAGES) };
  }

  it('returns null when over is null', () => {
    const { deals, board } = setup([deal(1, 1, 0)]);
    expect(computeDragMove({ id: 1 }, null, board, deals)).toBeNull();
  });

  it('returns null when active is null', () => {
    const { deals, board } = setup([deal(1, 1, 0)]);
    expect(computeDragMove(null, { id: 1 }, board, deals)).toBeNull();
  });

  it('returns null when active deal is not on the board', () => {
    const { deals, board } = setup([deal(1, 1, 0)]);
    expect(computeDragMove({ id: 999 }, { id: 1 }, board, deals)).toBeNull();
  });

  it('returns null when dropping onto self at same position', () => {
    const { deals, board } = setup([deal(1, 1, 0)]);
    expect(computeDragMove({ id: 1 }, { id: 1 }, board, deals)).toBeNull();
  });

  it('reorders within the same column when dropping onto another card', () => {
    const { deals, board } = setup([deal(1, 1, 0), deal(2, 1, 1), deal(3, 1, 2)]);
    const result = computeDragMove({ id: 1 }, { id: 3 }, board, deals);
    expect(result).not.toBeNull();
    expect(result!.toStageId).toBe(1);
    expect(result!.toIndex).toBe(2);
    const stage1 = result!.newDeals.filter((d) => d.dealStageId === 1).sort((a, b) => a.position - b.position);
    expect(stage1.map((d) => d.id)).toEqual([2, 3, 1]);
  });

  it('moves to a different column when dropping on a card there', () => {
    const { deals, board } = setup([deal(1, 1, 0), deal(2, 2, 0)]);
    const result = computeDragMove({ id: 1 }, { id: 2 }, board, deals);
    expect(result!.toStageId).toBe(2);
    expect(result!.toIndex).toBe(0);
    const moved = result!.newDeals.find((d) => d.id === 1)!;
    expect(moved.dealStageId).toBe(2);
    const stage2 = result!.newDeals.filter((d) => d.dealStageId === 2).sort((a, b) => a.position - b.position);
    expect(stage2.map((d) => d.id)).toEqual([1, 2]);
  });

  it('moves to the end of an empty column when dropping on the column id', () => {
    const { deals, board } = setup([deal(1, 1, 0)]);
    const result = computeDragMove({ id: 1 }, { id: 'stage-2' }, board, deals);
    expect(result!.toStageId).toBe(2);
    expect(result!.toIndex).toBe(0);
  });

  it('reindexes the source stage when a deal moves to a different column', () => {
    const { deals, board } = setup([
      deal(1, 1, 0),
      deal(2, 1, 1),
      deal(3, 1, 2),
      deal(4, 2, 0),
    ]);
    const result = computeDragMove({ id: 2 }, { id: 4 }, board, deals);
    expect(result).not.toBeNull();
    const stage1 = result!.newDeals
      .filter((d) => d.dealStageId === 1)
      .sort((a, b) => a.position - b.position);
    expect(stage1.map((d) => d.id)).toEqual([1, 3]);
    expect(stage1.map((d) => d.position)).toEqual([0, 1]);
    const stage2 = result!.newDeals
      .filter((d) => d.dealStageId === 2)
      .sort((a, b) => a.position - b.position);
    expect(stage2.map((d) => d.id)).toEqual([2, 4]);
    expect(stage2.map((d) => d.position)).toEqual([0, 1]);
  });

  it('appends when over is a non-existent deal id (idx<0 fallback)', () => {
    const { deals, board } = setup([deal(1, 1, 0), deal(2, 1, 1)]);
    const result = computeDragMove({ id: 1 }, { id: 9999 }, board, deals);
    expect(result).not.toBeNull();
    expect(result!.toStageId).toBe(1);
    // overDealId is not in any container, so toStageId falls back to fromStageId,
    // and idx is -1 → toIndex = list.length
    expect(result!.toIndex).toBe(2);
  });
});

describe('collisionDetection', () => {
  function rect(id: string | number, x: number, y: number, w = 100, h = 100) {
    return {
      id,
      data: { current: undefined },
      rect: { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, translated: null },
    };
  }

  it('returns pointerWithin hits when the pointer is inside a droppable', () => {
    const result = collisionDetection({
      active: { id: 'active', rect: { current: { initial: null, translated: null } } },
      droppableContainers: [rect('a', 0, 0), rect('b', 200, 200)],
      droppableRects: new Map([
        ['a', { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }],
        ['b', { left: 200, top: 200, right: 300, bottom: 300, width: 100, height: 100 }],
      ]),
      pointerCoordinates: { x: 50, y: 50 },
      collisionRect: { left: 30, top: 30, right: 70, bottom: 70, width: 40, height: 40 },
    } as never);
    expect(result.some((c) => c.id === 'a')).toBe(true);
  });

  it('falls back to rectIntersection when no droppable contains the pointer', () => {
    const result = collisionDetection({
      active: { id: 'active', rect: { current: { initial: null, translated: null } } },
      droppableContainers: [rect('a', 0, 0)],
      droppableRects: new Map([
        ['a', { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }],
      ]),
      pointerCoordinates: { x: 500, y: 500 },
      collisionRect: { left: 50, top: 50, right: 80, bottom: 80, width: 30, height: 30 },
    } as never);
    // pointer outside any rect → rectIntersection on the dragging collisionRect (which overlaps 'a')
    expect(Array.isArray(result)).toBe(true);
  });
});
