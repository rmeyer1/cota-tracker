import type { VehiclesSnapshotV2 } from "@shared/contract";
import { vehiclesSnapshotV2Schema } from "@shared/contract";
import { adaptV1Response, adaptWsMessage } from "./liveAdapter";

export interface DecodedPayload {
  snapshot: VehiclesSnapshotV2;
  /** Server clock reading carried by a v2 payload, when present. */
  serverTimeMs: number | null;
}

function asRecord(payload: unknown): Record<string, unknown> | null {
  if (typeof payload !== "object" || payload === null) return null;
  return payload as Record<string, unknown>;
}

function isV2Candidate(payload: unknown): boolean {
  const record = asRecord(payload);
  if (!record) return false;
  return record.v === 2 || "feedTime" in record || "serverTime" in record;
}

function parseV2(payload: unknown): DecodedPayload | null {
  const parsed = vehiclesSnapshotV2Schema.safeParse(payload);
  if (!parsed.success) return null;
  return { snapshot: parsed.data, serverTimeMs: parsed.data.serverTime };
}

/** Validates an incoming REST payload, accepting either the v2 contract or the legacy v1 shape. */
export function decodeRestPayload(
  payload: unknown,
  serverTimeMs: number
): DecodedPayload | null {
  if (isV2Candidate(payload)) return parseV2(payload);
  try {
    return { snapshot: adaptV1Response(payload, serverTimeMs), serverTimeMs: null };
  } catch {
    return null;
  }
}

/** Validates an incoming WS frame; heartbeats and malformed frames resolve to null. */
export function decodeWsPayload(
  payload: unknown,
  serverTimeMs: number
): DecodedPayload | null {
  const record = asRecord(payload);
  if (isV2Candidate(payload)) return parseV2(payload);
  if (record && isV2Candidate(record.data)) return parseV2(record.data);
  if (record && isV2Candidate(record.snapshot)) return parseV2(record.snapshot);
  const snapshot = adaptWsMessage(payload, serverTimeMs);
  return snapshot ? { snapshot, serverTimeMs: null } : null;
}
