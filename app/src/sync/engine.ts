// Sync engine: HLC clock + change stamping + devices + conflicts + snapshot merge.
// Local-first, offline; LAN pairing happens over WebRTC (see transport.ts).
import type { Table } from 'dexie';
import { db, type Device, type ConflictRow } from '../db/db';
import { parseHlc, nextHlc, serializeHlc, compareHlc, type Hlc } from './hlc';
import { mergeData, mergeStamps, type StampMap, type SyncData } from './merge';
import { uid } from '../lib/dates';
import type { Settings } from '../lib/types';

const ENTITY_TABLE: Record<string, Table<any, any>> = {
  task: db.tasks,
  routine: db.routines,
  checkin: db.checkins,
  long: db.longTasks,
  sub: db.subTasks,
  daylog: db.dayLogs,
  week: db.weeks,
  focus: db.focusSessions,
};

let deviceId = '';
let hlc: Hlc | null = null;
let initPromise: Promise<string> | null = null;
let stampingEnabled = true;
let hookInstalled = false;

export function getDeviceId(): string {
  return deviceId;
}

export function ensureClock(): Promise<string> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const idRow = await db.meta.get('deviceId');
    if (idRow && typeof idRow.value === 'string') {
      deviceId = idRow.value;
    } else {
      deviceId = 'dev-' + Math.random().toString(36).slice(2, 10);
      await db.meta.put({ key: 'deviceId', value: deviceId });
    }
    const clkRow = await db.meta.get('clock');
    hlc = parseHlc(typeof clkRow?.value === 'string' ? clkRow.value : null) || { ts: Date.now(), counter: 0, deviceId };
    return deviceId;
  })();
  return initPromise;
}

function bumpClock(): string {
  hlc = nextHlc(hlc, deviceId || 'dev-unknown');
  const s = serializeHlc(hlc);
  db.meta.put({ key: 'clock', value: s }).catch(() => {});
  return s;
}

function advanceClockPast(stamps: StampMap): void {
  let max: Hlc | null = null;
  for (const s of Object.values(stamps)) {
    const h = parseHlc(s.hlc);
    if (h && (!max || compareHlc(h, max) > 0)) max = h;
  }
  if (max && hlc && compareHlc(max, hlc) > 0) {
    hlc = { ts: max.ts, counter: max.counter, deviceId };
  }
}

export function setStampingEnabled(enabled: boolean): void {
  stampingEnabled = enabled;
}

export function installStampHook(): void {
  if (hookInstalled) return;
  hookInstalled = true;
  const entries: [string, Table<any, any>][] = [
    ['task', db.tasks], ['routine', db.routines], ['checkin', db.checkins],
    ['long', db.longTasks], ['sub', db.subTasks], ['daylog', db.dayLogs],
    ['week', db.weeks], ['focus', db.focusSessions], ['settings', db.settings],
  ];
  for (const [prefix, table] of entries) {
    table.hook('creating', (key) => { stampRow(`${prefix}:${key}`, 0); });
    table.hook('updating', (key) => { stampRow(`${prefix}:${key}`, 0); });
    table.hook('deleting', (key) => { stampRow(`${prefix}:${key}`, 1); });
  }
}

function stampRow(key: string, deleted: 0 | 1): void {
  if (!stampingEnabled) return;
  db.syncStamps.put({ key, hlc: bumpClock(), deleted }).catch(() => {});
}

export function resetSyncState(): void {
  hlc = null;
  initPromise = null;
  deviceId = '';
}

/* ---------------- stamps ---------------- */

export async function getStamps(): Promise<StampMap> {
  const rows = await db.syncStamps.toArray();
  const map: StampMap = {};
  for (const r of rows) map[r.key] = { hlc: r.hlc, deleted: r.deleted };
  return map;
}

/* ---------------- devices ---------------- */

export async function registerDevice(name?: string): Promise<Device> {
  const id = await ensureClock();
  const existing = await db.devices.get(id);
  const d: Device = existing || { id, name: name || '本机', createdAt: new Date().toISOString(), lastSeen: new Date().toISOString() };
  if (!existing || (name && name !== existing.name)) {
    if (name) d.name = name;
    await db.devices.put(d);
  }
  return d;
}

export async function getDevices(): Promise<Device[]> {
  return db.devices.toArray();
}

export async function upsertPeerDevice(id: string, name: string): Promise<void> {
  const existing = await db.devices.get(id);
  const d: Device = existing || { id, name: name || id, createdAt: new Date().toISOString(), lastSeen: new Date().toISOString() };
  d.lastSeen = new Date().toISOString();
  if (name) d.name = name;
  await db.devices.put(d);
}

/* ---------------- conflicts ---------------- */

export async function getConflicts(): Promise<ConflictRow[]> {
  const rows = await db.conflicts.toArray();
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function resolveConflict(id: string, keepRemote: boolean): Promise<boolean> {
  const c = await db.conflicts.get(id);
  if (!c) return false;
  const table = ENTITY_TABLE[c.entity];
  if (!table) return false;
  const chosen = keepRemote ? c.remote : c.local;
  try {
    await table.put(JSON.parse(chosen));
  } catch {
    return false;
  }
  await db.syncStamps.put({ key: `${c.entity}:${c.entityId}`, hlc: bumpClock(), deleted: 0 });
  await db.conflicts.delete(id);
  return true;
}

/* ---------------- snapshot merge ---------------- */

export interface SyncBundle {
  schemaVersion: number;
  exportedAt: string;
  app: string;
  device: { id: string; name: string };
  data: SyncData;
  stamps: StampMap;
}

const SETTINGS_FALLBACK: Settings = {
  theme: 'auto', font: 'md', motion: true, userName: '', prompts: [], focusDefaultMin: 25, focusSound: true,
};

export async function buildSyncBundle(): Promise<SyncBundle> {
  const device = await registerDevice();
  const [tasks, routines, checkins, longTasks, subTasks, dayLogs, focusSessions, weeks, settingsRow, stamps] =
    await Promise.all([
      db.tasks.toArray(), db.routines.toArray(), db.checkins.toArray(), db.longTasks.toArray(),
      db.subTasks.toArray(), db.dayLogs.toArray(), db.focusSessions.toArray(), db.weeks.toArray(),
      db.settings.get('main'),
      getStamps(),
    ]);
  return {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    app: 'weekloop',
    device: { id: device.id, name: device.name },
    data: { tasks, routines, checkins, longTasks, subTasks, dayLogs, focusSessions, weeks, settings: settingsRow?.value ?? SETTINGS_FALLBACK },
    stamps,
  };
}

export async function mergeIntoLocal(remote: SyncBundle): Promise<{ conflicts: number; imported: number }> {
  const local = await buildSyncBundle();
  const { merged, conflicts } = mergeData(local.data, remote.data, local.stamps, remote.stamps);
  const mergedStamps = mergeStamps(local.stamps, remote.stamps);
  advanceClockPast(remote.stamps);

  const conflictRows: ConflictRow[] = conflicts.map((c) => ({
    id: uid('cf'),
    entity: c.entity,
    entityId: c.entityId,
    field: c.field,
    local: c.local,
    remote: c.remote,
    createdAt: new Date().toISOString(),
  }));

  setStampingEnabled(false);
  try {
    await db.transaction('rw', db.tables, async () => {
      await Promise.all(db.tables.map((t) => t.clear()));
      await db.settings.put({ key: 'main', value: merged.settings });
      await db.tasks.bulkPut(merged.tasks);
      await db.routines.bulkPut(merged.routines);
      await db.checkins.bulkPut(merged.checkins);
      await db.longTasks.bulkPut(merged.longTasks);
      await db.subTasks.bulkPut(merged.subTasks);
      await db.dayLogs.bulkPut(merged.dayLogs);
      await db.weeks.bulkPut(merged.weeks);
      await db.focusSessions.bulkPut(merged.focusSessions);
      await db.syncStamps.bulkPut(Object.entries(mergedStamps).map(([key, s]) => ({ key, hlc: s.hlc, deleted: s.deleted })));
      await db.conflicts.bulkPut(conflictRows);
      await db.meta.put({ key: 'clockOffsetDays', value: 0 });
    });
  } finally {
    setStampingEnabled(true);
  }

  if (remote.device?.id) await upsertPeerDevice(remote.device.id, remote.device.name);
  return { conflicts: conflictRows.length, imported: merged.tasks.length };
}
