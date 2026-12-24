import type { VisibilityMonitor } from "../../../client/src/transport/visibility";

export const vehicle = {
  vehicleId: "11413",
  tripId: "1071486",
  routeId: "023",
  latitude: 40.06,
  longitude: -82.9,
  bearing: 95,
  speed: 4.5,
  timestamp: 1798086364,
  label: "1413",
  currentStopSequence: 454,
  stopId: "6405",
  currentStatus: "IN_TRANSIT_TO",
};

export function v1Payload(lastUpdated: number) {
  return { vehicles: [vehicle], lastUpdated, count: 1 };
}

export function response(
  body: unknown,
  headers: Record<string, string> = {},
  status = 200
) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    json: async () => body,
  };
}

export class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;

  constructor(public readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  close() {
    this.closed = true;
  }
}

export class FakeVisibility implements VisibilityMonitor {
  hidden = false;
  listeners = new Set<(hidden: boolean) => void>();
  isHidden() {
    return this.hidden;
  }
  subscribe(listener: (hidden: boolean) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  setHidden(hidden: boolean) {
    this.hidden = hidden;
    for (const listener of [...this.listeners]) listener(hidden);
  }
}

export async function flush(times = 4) {
  for (let i = 0; i < times; i++) await Promise.resolve();
}
