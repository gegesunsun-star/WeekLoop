// Snapshot merge with per-entity HLC LWW + conflict capture + tombstone handling (PRD §9.4 / D07).
// Pure, no I/O — fully unit-testable.
import { parseHlc, type Hlc } from './hlc';
import type {
  Task, Routine, Checkin, LongTask, SubTask, DayLog, WeekRecord, FocusSession, Settings,
} from '../lib/types';

export interface SyncConflict {
  id: string;
  entity: string;
  entityId: string;
  field: string;
  local: string; // JSON snapshot of the local version
  remote: string; // JSON snapshot of the remote version
  createdAt: string;
}

export type StampConflict = Omit<SyncConflict, 'id' | 'createdAt'>;

export interface StampEntry {
  hlc: string;
  deleted: 0 | 1;
}

export type StampMap = Record<string, StampEntry>; // key "entity:id" (or "settings:main")

export interface SyncData {
  tasks: Task[];
  routines: Routine[];
  checkins: Checkin[];
  longTasks: LongTask[];
  subTasks: SubTask[];
  dayLogs: DayLog[];
  weeks: WeekRecord[];
  focusSessions: FocusSession[];
  settings: Settings;
}

function toHlc(e?: StampEntry): Hlc | null {
  return e ? parseHlc(e.hlc) : null;
}

function compare(a: Hlc | null, b: Hlc | null): number {
  if (a && b) {
    if (a.ts !== b.ts) return a.ts < b.ts ? -1 : 1;
    if (a.counter !== b.counter) return a.counter < b.counter ? -1 : 1;
    return 0; // concurrent (equal logical time); deviceId is not a newer/older signal
  }
  if (a) return 1;
  if (b) return -1;
  return 0;
}

export function mergeEntities<T>(
  local: T[],
  remote: T[],
  entity: string,
  localStamps: StampMap,
  remoteStamps: StampMap,
  keyOf: (t: T) => string,
  snapshot: (t: T) => string = (t) => JSON.stringify(t),
): { merged: T[]; conflicts: StampConflict[] } {
  const conflicts: StampConflict[] = [];
  const key = (t: T) => `${entity}:${keyOf(t)}`;

  // Tombstone filtering: a side's newer deletion beats the other side's live row.
  const deletedRemotely = new Set<string>();
  const deletedLocally = new Set<string>();
  for (const [k, rs] of Object.entries(remoteStamps)) {
    if (rs.deleted === 1) {
      const ls = localStamps[k];
      if (ls && ls.deleted === 0 && compare(toHlc(rs), toHlc(ls)) >= 0) deletedRemotely.add(k);
    }
  }
  for (const [k, ls] of Object.entries(localStamps)) {
    if (ls.deleted === 1) {
      const rs = remoteStamps[k];
      if (rs && rs.deleted === 0 && compare(toHlc(ls), toHlc(rs)) >= 0) deletedLocally.add(k);
    }
  }

  const map = new Map<string, { local?: T; remote?: T }>();
  for (const t of local) {
    if (deletedRemotely.has(key(t))) continue;
    const e = map.get(keyOf(t)) ?? {};
    e.local = t;
    map.set(keyOf(t), e);
  }
  for (const t of remote) {
    if (deletedLocally.has(key(t))) continue;
    const e = map.get(keyOf(t)) ?? {};
    e.remote = t;
    map.set(keyOf(t), e);
  }

  const merged: T[] = [];
  for (const [id, e] of map) {
    if (!e.remote) { merged.push(e.local!); continue; }
    if (!e.local) { merged.push(e.remote); continue; }
    const cmp = compare(toHlc(localStamps[`${entity}:${id}`]), toHlc(remoteStamps[`${entity}:${id}`]));
    if (cmp > 0) { merged.push(e.local); continue; }
    if (cmp < 0) { merged.push(e.remote); continue; }
    const ls = snapshot(e.local);
    const rs = snapshot(e.remote);
    if (ls === rs) { merged.push(e.local); continue; }
    conflicts.push({ entity, entityId: id, field: '*', local: ls, remote: rs });
    merged.push(e.local);
  }
  return { merged, conflicts };
}

export function mergeStamps(local: StampMap, remote: StampMap): StampMap {
  const out: StampMap = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[k];
    const r = remote[k];
    if (!l) { out[k] = r; continue; }
    if (!r) { out[k] = l; continue; }
    out[k] = compare(toHlc(l), toHlc(r)) >= 0 ? l : r;
  }
  return out;
}

const byId = <T extends { id: string }>(t: T) => t.id;

export function mergeData(
  local: SyncData,
  remote: SyncData,
  localStamps: StampMap,
  remoteStamps: StampMap,
): { merged: SyncData; conflicts: StampConflict[] } {
  const conflicts: StampConflict[] = [];
  const run = <T>(entity: string, l: T[], r: T[], keyOf: (t: T) => string) => {
    const res = mergeEntities(l, r, entity, localStamps, remoteStamps, keyOf);
    conflicts.push(...res.conflicts);
    return res.merged;
  };
  const settings = pickSettings(local.settings, remote.settings, localStamps, remoteStamps);
  return {
    merged: {
      tasks: run('task', local.tasks, remote.tasks, byId),
      routines: run('routine', local.routines, remote.routines, byId),
      checkins: run('checkin', local.checkins, remote.checkins, byId),
      longTasks: run('long', local.longTasks, remote.longTasks, byId),
      subTasks: run('sub', local.subTasks, remote.subTasks, byId),
      dayLogs: run('daylog', local.dayLogs, remote.dayLogs, (d) => d.date),
      weeks: run('week', local.weeks, remote.weeks, (w) => w.weekKey),
      focusSessions: run('focus', local.focusSessions, remote.focusSessions, byId),
      settings,
    },
    conflicts,
  };
}

function pickSettings(
  local: Settings,
  remote: Settings,
  localStamps: StampMap,
  remoteStamps: StampMap,
): Settings {
  const cmp = compare(toHlc(localStamps['settings:main']), toHlc(remoteStamps['settings:main']));
  if (cmp > 0) return local;
  if (cmp < 0) return remote;
  return local;
}
