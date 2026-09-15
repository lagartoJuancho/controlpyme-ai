/**
 * Financial Audit — Event ordinal contracts.
 * EP-14-006, D-ARCH-079.
 *
 * event_ordinal allows reconstructing logical order within a commit/flow.
 * Events with the same command_id should have sequential ordinals starting from 0.
 */

export type EventOrdinal = number;

export function validateEventOrdinal(ordinal: unknown): ordinal is EventOrdinal {
  return (
    typeof ordinal === "number" &&
    Number.isInteger(ordinal) &&
    ordinal >= 0 &&
    Number.isSafeInteger(ordinal)
  );
}

export function validateOrdinalSequence(ordinals: EventOrdinal[]): boolean {
  if (ordinals.length === 0) {
    return true;
  }

  if (ordinals[0] !== 0) {
    return false;
  }

  for (let i = 1; i < ordinals.length; i++) {
    const current = ordinals[i];
    const previous = ordinals[i - 1];
    if (current === undefined || previous === undefined || current !== previous + 1) {
      return false;
    }
  }

  return true;
}

export function nextOrdinal(current: EventOrdinal): EventOrdinal {
  return current + 1;
}
