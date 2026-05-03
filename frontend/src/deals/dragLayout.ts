import { pointerWithin, rectIntersection } from '@dnd-kit/core';
import type { CollisionDetection } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import type { Deal, DealStage } from './api';

export const collisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  return pointerHits.length > 0 ? pointerHits : rectIntersection(args);
};

export interface BoardLayout {
  byStage: Map<number, Deal[]>;
}

export function layout(deals: Deal[], stages: DealStage[]): BoardLayout {
  const byStage = new Map<number, Deal[]>();
  for (const s of stages) byStage.set(s.id, []);
  for (const d of deals) {
    const list = byStage.get(d.dealStageId);
    if (list) list.push(d);
  }
  for (const list of byStage.values()) list.sort((a, b) => a.position - b.position);
  return { byStage };
}

export function findContainer(board: BoardLayout, dealId: number): number | null {
  for (const [stageId, list] of board.byStage.entries()) {
    if (list.some((d) => d.id === dealId)) return stageId;
  }
  return null;
}

export interface DragMove {
  dealId: number;
  toStageId: number;
  toIndex: number;
  newDeals: Deal[];
}

export function computeDragMove(
  active: { id: string | number } | null,
  over: { id: string | number } | null,
  board: BoardLayout,
  deals: Deal[],
): DragMove | null {
  if (!active || !over) return null;

  const dealId = Number(active.id);
  const fromStageId = findContainer(board, dealId);
  if (fromStageId == null) return null;

  const overId = String(over.id);
  let toStageId: number;
  let toIndex: number;
  if (overId.startsWith('stage-')) {
    toStageId = Number(overId.slice('stage-'.length));
    toIndex = board.byStage.get(toStageId)!.length;
  } else {
    const overDealId = Number(over.id);
    toStageId = findContainer(board, overDealId) ?? fromStageId;
    const list = board.byStage.get(toStageId)!;
    const idx = list.findIndex((d) => d.id === overDealId);
    toIndex = idx < 0 ? list.length : idx;
  }

  const sourceList = board.byStage.get(fromStageId)!;
  const fromIndex = sourceList.findIndex((d) => d.id === dealId);
  if (fromStageId === toStageId && fromIndex === toIndex) return null;

  const newDeals = deals.map((d) => ({ ...d }));
  const moving = newDeals.find((d) => d.id === dealId)!;
  moving.dealStageId = toStageId;
  moving.position = toIndex;

  if (fromStageId === toStageId) {
    const list = newDeals.filter((d) => d.dealStageId === toStageId);
    const reordered = arrayMove(list, fromIndex, toIndex);
    reordered.forEach((d, i) => { d.position = i; });
  } else {
    const target = newDeals.filter((d) => d.dealStageId === toStageId && d.id !== dealId);
    target.splice(toIndex, 0, moving);
    target.forEach((d, i) => { d.position = i; });
    const source = newDeals.filter((d) => d.dealStageId === fromStageId && d.id !== dealId);
    source.forEach((d, i) => { d.position = i; });
  }

  return { dealId, toStageId, toIndex, newDeals };
}
