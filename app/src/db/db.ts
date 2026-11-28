// IndexedDB schema via Dexie (PRD §9.3). Local-first, offline.
import Dexie, { type Table } from 'dexie';
import type {
  Task, Routine, Checkin, LongTask, SubTask, DayLog, WeekRecord, FocusSession, Settings,
} from '../lib/types';

export interface SettingsRow {
  key: string;
  value: Settings;
}

export interface MetaRow {
  key: string;
  value: number | string;
}

export interface Device {
  id: string;
  name: string;
  createdAt: string;
  lastSeen: string;
}

export interface ConflictRow {
  id: string;
  entity: string;
  entityId: string;
  field: string;
  local: string;
  remote: string;
  createdAt: string;
}

export interface SyncStampRow {
  key: string; // "entity:id" or "settings:main"
  hlc: string;
  deleted: 0 | 1;
}

export class WeekLoopDB extends Dexie {
  tasks!: Table<Task, string>;
  routines!: Table<Routine, string>;
  checkins!: Table<Checkin, string>;
  longTasks!: Table<LongTask, string>;
  subTasks!: Table<SubTask, string>;
  dayLogs!: Table<DayLog, string>;
  weeks!: Table<WeekRecord, string>;
  focusSessions!: Table<FocusSession, string>;
  settings!: Table<SettingsRow, string>;
  meta!: Table<MetaRow, string>;
  devices!: Table<Device, string>;
  conflicts!: Table<ConflictRow, string>;
  syncStamps!: Table<SyncStampRow, string>;

  constructor() {
    super('weekloop');
    this.version(1).stores({
      tasks: 'id, plannedDate, status, longTaskId, subTaskId, deletedAt, [deletedAt+plannedDate]',
      routines: 'id, archivedAt',
      checkins: 'id, routineId, date, [routineId+date]',
      longTasks: 'id, status, deletedAt',
      subTasks: 'id, longTaskId, deletedAt',
      dayLogs: 'date',
      weeks: 'weekKey',
      focusSessions: 'id, date, taskId, [date+status]',
      settings: 'key',
      meta: 'key',
    });
    this.version(2).stores({
      tasks: 'id, plannedDate, status, longTaskId, subTaskId, deletedAt, [deletedAt+plannedDate]',
      routines: 'id, archivedAt',
      checkins: 'id, routineId, date, [routineId+date]',
      longTasks: 'id, status, deletedAt',
      subTasks: 'id, longTaskId, deletedAt',
      dayLogs: 'date',
      weeks: 'weekKey',
      focusSessions: 'id, date, taskId, [date+status]',
      settings: 'key',
      meta: 'key',
      devices: 'id',
      conflicts: 'id, entityId',
      syncStamps: 'key',
    });
  }
}

export const db = new WeekLoopDB();
