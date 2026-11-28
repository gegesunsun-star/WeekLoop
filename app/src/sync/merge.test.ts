import { describe, it, expect } from 'vitest';
import { mergeEntities, mergeStamps, mergeData, type StampMap, type SyncData } from './merge';
import type { Task, Settings } from '../lib/types';

const mkTask = (id: string, title: string): Task => ({
  id, title, note: '', status: 'todo', plannedDate: '2026-11-23', priority: 0, tags: [],
  estimateMin: 0, longTaskId: null, subTaskId: null, sortKey: '0', createdAt: '', completedAt: null, deletedAt: null,
});

const baseSettings: Settings = {
  theme: 'auto', font: 'md', motion: true, userName: '', prompts: [], focusDefaultMin: 25, focusSound: true,
};

const emptyData = (): SyncData => ({
  tasks: [], routines: [], checkins: [], longTasks: [], subTasks: [], dayLogs: [], weeks: [], focusSessions: [],
  settings: baseSettings,
});

const byId = (t: Task) => t.id;

describe('mergeEntities', () => {
  it('picks the newer entity by HLC', () => {
    const local = [mkTask('t1', 'old')];
    const remote = [mkTask('t1', 'new')];
    const ls: StampMap = { 'task:t1': { hlc: '1:0:a', deleted: 0 } };
    const rs: StampMap = { 'task:t1': { hlc: '2:0:b', deleted: 0 } };
    const { merged, conflicts } = mergeEntities(local, remote, 'task', ls, rs, byId);
    expect(merged).toHaveLength(1);
    expect(merged[0].title).toBe('new');
    expect(conflicts).toHaveLength(0);
  });

  it('keeps local-only and remote-only entities', () => {
    const { merged } = mergeEntities([mkTask('t1', 'a')], [mkTask('t2', 'b')], 'task', {}, {}, byId);
    expect(merged.map((t) => t.id).sort()).toEqual(['t1', 't2']);
  });

  it('records a conflict on equal HLC with different content (keeps local)', () => {
    const local = [mkTask('t1', 'local version')];
    const remote = [mkTask('t1', 'remote version')];
    const ls: StampMap = { 'task:t1': { hlc: '5:0:a', deleted: 0 } };
    const rs: StampMap = { 'task:t1': { hlc: '5:0:b', deleted: 0 } };
    const { merged, conflicts } = mergeEntities(local, remote, 'task', ls, rs, byId);
    expect(merged[0].title).toBe('local version');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].entityId).toBe('t1');
  });

  it('local tombstone deletes a stale remote row', () => {
    const local: Task[] = [];
    const remote = [mkTask('t1', 'remote copy')];
    const ls: StampMap = { 'task:t1': { hlc: '9:0:a', deleted: 1 } };
    const rs: StampMap = { 'task:t1': { hlc: '2:0:b', deleted: 0 } };
    const { merged } = mergeEntities(local, remote, 'task', ls, rs, byId);
    expect(merged).toHaveLength(0);
  });

  it('remote tombstone deletes a stale local row', () => {
    const local = [mkTask('t1', 'local copy')];
    const remote: Task[] = [];
    const ls: StampMap = { 'task:t1': { hlc: '2:0:a', deleted: 0 } };
    const rs: StampMap = { 'task:t1': { hlc: '9:0:b', deleted: 1 } };
    const { merged } = mergeEntities(local, remote, 'task', ls, rs, byId);
    expect(merged).toHaveLength(0);
  });

  it('older tombstone does not delete a newer live row', () => {
    const local = [mkTask('t1', 'newer local')];
    const remote = [mkTask('t1', 'older remote')];
    const ls: StampMap = { 'task:t1': { hlc: '5:0:a', deleted: 0 } };
    const rs: StampMap = { 'task:t1': { hlc: '3:0:b', deleted: 1 } };
    const { merged } = mergeEntities(local, remote, 'task', ls, rs, byId);
    expect(merged).toHaveLength(1);
    expect(merged[0].title).toBe('newer local');
  });
});

describe('mergeStamps', () => {
  it('picks the newer stamp per key and unions keys', () => {
    const ls: StampMap = { 'task:t1': { hlc: '1:0:a', deleted: 0 }, 'task:t2': { hlc: '5:0:a', deleted: 0 } };
    const rs: StampMap = { 'task:t1': { hlc: '9:0:b', deleted: 0 }, 'task:t3': { hlc: '2:0:b', deleted: 0 } };
    const out = mergeStamps(ls, rs);
    expect(out['task:t1']).toEqual({ hlc: '9:0:b', deleted: 0 });
    expect(out['task:t2']).toEqual({ hlc: '5:0:a', deleted: 0 });
    expect(out['task:t3']).toEqual({ hlc: '2:0:b', deleted: 0 });
  });
});

describe('mergeData', () => {
  it('merges settings by settings:main stamp (newer wins)', () => {
    const local = emptyData();
    const remote = emptyData();
    local.settings = { ...baseSettings, userName: 'Local' };
    remote.settings = { ...baseSettings, userName: 'Remote' };
    const ls: StampMap = { 'settings:main': { hlc: '1:0:a', deleted: 0 } };
    const rs: StampMap = { 'settings:main': { hlc: '2:0:b', deleted: 0 } };
    const { merged } = mergeData(local, remote, ls, rs);
    expect(merged.settings.userName).toBe('Remote');
  });

  it('merges every entity collection', () => {
    const local = emptyData();
    const remote = emptyData();
    local.tasks = [mkTask('t1', 'a')];
    remote.tasks = [mkTask('t1', 'b'), mkTask('t2', 'c')];
    const ls: StampMap = { 'task:t1': { hlc: '1:0:a', deleted: 0 } };
    const rs: StampMap = { 'task:t1': { hlc: '2:0:b', deleted: 0 }, 'task:t2': { hlc: '2:0:b', deleted: 0 } };
    const { merged, conflicts } = mergeData(local, remote, ls, rs);
    expect(merged.tasks.map((t) => t.title).sort()).toEqual(['b', 'c']);
    expect(conflicts).toHaveLength(0);
  });
});
