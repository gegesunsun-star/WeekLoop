// Hybrid Logical Clock (PRD §9.4 / D07). Pure, no I/O.
export interface Hlc {
  ts: number;
  counter: number;
  deviceId: string;
}

export function serializeHlc(h: Hlc): string {
  return `${h.ts}:${h.counter}:${h.deviceId}`;
}

export function parseHlc(s: string | null | undefined): Hlc | null {
  if (!s) return null;
  const parts = s.split(':');
  if (parts.length !== 3) return null;
  const ts = Number(parts[0]);
  const counter = Number(parts[1]);
  if (!Number.isFinite(ts) || !Number.isFinite(counter) || !parts[2]) return null;
  return { ts, counter, deviceId: parts[2] };
}

export function compareHlc(a: Hlc, b: Hlc): number {
  if (a.ts !== b.ts) return a.ts < b.ts ? -1 : 1;
  if (a.counter !== b.counter) return a.counter < b.counter ? -1 : 1;
  if (a.deviceId === b.deviceId) return 0;
  return a.deviceId < b.deviceId ? -1 : 1;
}

export function nextHlc(prev: Hlc | null, deviceId: string, nowTs: number = Date.now()): Hlc {
  if (!prev) return { ts: nowTs, counter: 0, deviceId };
  const ts = Math.max(nowTs, prev.ts);
  const counter = ts === prev.ts ? prev.counter + 1 : 0;
  return { ts, counter, deviceId };
}
