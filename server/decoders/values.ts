import type { DirectionId, VehicleStatusV2 } from "../../shared/contract";

export function hasOwn(obj: unknown, key: string): boolean {
  return (
    typeof obj === "object" &&
    obj !== null &&
    Object.prototype.hasOwnProperty.call(obj, key)
  );
}

export function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function firstText(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.length > 0) return value;
  }
  return "";
}

function toPlainNumber(value: unknown): unknown {
  if (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { toNumber?: unknown }).toNumber === "function"
  ) {
    return (value as { toNumber(): number }).toNumber();
  }
  return value;
}

export function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const numeric = Number(toPlainNumber(value));
  return Number.isFinite(numeric) ? numeric : null;
}

export function intOrNull(value: unknown): number | null {
  const numeric = numberOrNull(value);
  return numeric === null ? null : Math.trunc(numeric);
}

export function epochOrNull(value: unknown): number | null {
  const numeric = intOrNull(value);
  return numeric === null || numeric <= 0 ? null : numeric;
}

export function ownNumber(obj: unknown, key: string): number | null {
  if (!hasOwn(obj, key)) return null;
  return numberOrNull((obj as Record<string, unknown>)[key]);
}

export function ownInt(obj: unknown, key: string): number | null {
  if (!hasOwn(obj, key)) return null;
  return intOrNull((obj as Record<string, unknown>)[key]);
}

export function ownEpoch(obj: unknown, key: string): number | null {
  if (!hasOwn(obj, key)) return null;
  return epochOrNull((obj as Record<string, unknown>)[key]);
}

export function directionOrNull(value: unknown): DirectionId {
  const numeric = numberOrNull(value);
  return numeric === 0 || numeric === 1 ? numeric : null;
}

export function ownDirection(obj: unknown): DirectionId {
  return hasOwn(obj, "directionId")
    ? directionOrNull((obj as Record<string, unknown>).directionId)
    : null;
}

const STATUS_MAP: Record<number, VehicleStatusV2> = {
  0: "INCOMING_AT",
  1: "STOPPED_AT",
  2: "IN_TRANSIT_TO",
};

export function statusOrNull(value: unknown): VehicleStatusV2 | null {
  const numeric = numberOrNull(value);
  if (numeric === null) return null;
  return STATUS_MAP[numeric] ?? null;
}
