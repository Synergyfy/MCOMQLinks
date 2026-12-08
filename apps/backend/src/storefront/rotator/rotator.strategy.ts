import {
  ROTATION_STRATEGIES,
  type RotationStrategy,
} from '../../common/domain.constants';
import type {
  EligibleRotatorItem,
  RotatorItemDefinition,
} from './rotator.types';

export type RandomSource = () => number;

/**
 * Order independent of the strategy. Higher priority wins, then the explicit
 * admin position, then a stable id tie-break.
 */
export function orderItems(
  items: readonly EligibleRotatorItem[],
): EligibleRotatorItem[] {
  return [...items].sort(
    (a, b) =>
      b.priority - a.priority ||
      a.position - b.position ||
      a.id.localeCompare(b.id),
  );
}

/**
 * Effective weight used by random and split. The live plan priority (1–10) is
 * authoritative so a plan upgrade or downgrade changes frequency without
 * needing to re-approve every campaign. A minimum weight of 1 guarantees that
 * lower-priority plans still receive fair exposure.
 */
export function effectiveWeight(item: RotatorItemDefinition): number {
  const priority = Number(item.planPriority ?? item.weight ?? 1);
  const base = Number.isFinite(priority) ? Math.min(10, Math.max(1, priority)) : 1;
  return item.business?.priorityBoost ? base * 2 : base;
}

export function withEffectiveWeights(
  items: readonly RotatorItemDefinition[],
): EligibleRotatorItem[] {
  return items.map((item) => ({
    ...item,
    effectiveWeight: effectiveWeight(item),
  }));
}

export function normalizePointer(pointer: number, length: number): number {
  if (length <= 0) return 0;
  const normalized = pointer % length;
  return normalized < 0 ? normalized + length : normalized;
}

/**
 * Sequential selection is anchored to the last shown item, not an index. If the
 * previous item is still eligible we continue after it; otherwise we restart at
 * the top of the ordered list. This keeps participants from being skipped when
 * items are added, paused or removed between scans.
 */
export function selectSequential(
  ordered: readonly EligibleRotatorItem[],
  lastItemId: string | null,
): { item: EligibleRotatorItem; index: number } | null {
  if (ordered.length === 0) return null;
  const previousIndex = lastItemId
    ? ordered.findIndex((item) => item.id === lastItemId)
    : -1;
  const index = previousIndex >= 0 ? (previousIndex + 1) % ordered.length : 0;
  return { item: ordered[index], index };
}

/**
 * Split selection walks the weight-expanded cycle without materialising the
 * duplicate slots. This is the same fairness contract as the legacy engine but
 * no longer depends on duplicate rows or a materialised array.
 */
export function selectSplit(
  ordered: readonly EligibleRotatorItem[],
  pointer: number,
): { item: EligibleRotatorItem; index: number; totalWeight: number; offset: number } | null {
  if (ordered.length === 0) return null;
  const totalWeight = ordered.reduce(
    (total, item) => total + Math.max(1, item.effectiveWeight),
    0,
  );
  const cursor = normalizePointer(pointer, totalWeight);
  let offset = cursor;
  for (let index = 0; index < ordered.length; index += 1) {
    const weight = Math.max(1, ordered[index].effectiveWeight);
    if (offset < weight) {
      return { item: ordered[index], index, totalWeight, offset: cursor };
    }
    offset -= weight;
  }
  // Defensive fallback; the loop always returns for a positive totalWeight.
  return { item: ordered[0], index: 0, totalWeight, offset: cursor };
}

export function selectRandom(
  ordered: readonly EligibleRotatorItem[],
  random: RandomSource = Math.random,
): { item: EligibleRotatorItem; index: number } | null {
  if (ordered.length === 0) return null;
  const totalWeight = ordered.reduce(
    (total, item) => total + Math.max(1, item.effectiveWeight),
    0,
  );
  let cursor = random() * totalWeight;
  for (let index = 0; index < ordered.length; index += 1) {
    cursor -= Math.max(1, ordered[index].effectiveWeight);
    if (cursor < 0) return { item: ordered[index], index };
  }
  return { item: ordered[ordered.length - 1], index: ordered.length - 1 };
}

/**
 * Pure selection contract shared by the live engine and admin preview.
 * It does not mutate pointer/counters; the caller owns that persistence.
 */
export interface StrategySelection {
  item: EligibleRotatorItem;
  index: number;
  nextPointer: number;
  nextLastItemId: string | null;
}

export function selectByStrategy(
  strategy: RotationStrategy,
  items: readonly EligibleRotatorItem[],
  state: { pointer: number; lastItemId: string | null },
  random: RandomSource = Math.random,
): StrategySelection | null {
  const ordered = orderItems(withEffectiveWeights(items));
  if (ordered.length === 0) return null;

  if (strategy === ROTATION_STRATEGIES.RANDOM) {
    const picked = selectRandom(ordered, random);
    if (!picked) return null;
    return {
      item: picked.item,
      index: picked.index,
      nextPointer: state.pointer,
      nextLastItemId: picked.item.id,
    };
  }

  if (strategy === ROTATION_STRATEGIES.SPLIT) {
    const picked = selectSplit(ordered, state.pointer);
    if (!picked) return null;
    return {
      item: picked.item,
      index: picked.index,
      nextPointer: (picked.offset + 1) % picked.totalWeight,
      nextLastItemId: picked.item.id,
    };
  }

  // sequential and scarcity share the stable last-item pointer. Scarcity only
  // differs in the eligible item set (exhausted items are filtered by caller).
  const picked = selectSequential(ordered, state.lastItemId);
  if (!picked) return null;
  return {
    item: picked.item,
    index: picked.index,
    nextPointer: (picked.index + 1) % ordered.length,
    nextLastItemId: picked.item.id,
  };
}
