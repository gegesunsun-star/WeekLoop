// Data repository: async queries + mutations over Dexie (PRD §9). Ported from prototype data.js.
import { db } from './db';
import {
  realTodayKey, keyAdd, isoWeekKey, weekStartOfKey, weekKeyAdd, uid,
} from '../lib/dates';
import {
  tasksOn, tasksInWeek as tasksInWeekMetric, overdueTasks, inboxTasks, doneTasksOn, longProgress, subProgress,
  routineWeekStat, routineStreak, routineVisibleOn, routinesOn, focusStatsOn, focusStatsInWeek, weekMetrics,
} from '../lib/metrics';
import type {
  Task, Routine, Checkin, LongTask, SubTask, DayLog, WeekRecord, FocusSession, Settings, WeekMetrics,
} from '../lib/types';
import { buildSeed } from '../lib/seed';
import {
  ensureClock, installStampHook, resetSyncState, setStampingEnabled,
} from '../sync/engine';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto', font: 'md', motion: true, userName: 'George', prompts: [], focusDefaultMin: 25, focusSound: true,
};

const nowISO = () => new Date().toISOString();

let clockOffsetDays = 0;
let initialized = false;

export function todayKey(): string {
  return keyAdd(realTodayKey(), clockOffsetDays);
}
export function currentWeekKey(): string {
  return isoWeekKey(todayKey());
}

async function ensureSeeded(): Promise<void> {
  const settingsCount = await db.settings.count();
  if (settingsCount === 0) {
    const seed = buildSeed(realTodayKey());
    await db.transaction('rw', [db.settings, db.meta, db.tasks, db.routines, db.checkins, db.longTasks, db.subTasks, db.dayLogs, db.weeks, db.focusSessions], async () => {
      await db.settings.put({ key: 'main', value: seed.settings });
      await db.meta.put({ key: 'clockOffsetDays', value: 0 });
      await db.tasks.bulkPut(seed.tasks);
      await db.routines.bulkPut(seed.routines);
      await db.checkins.bulkPut(seed.checkins);
      await db.longTasks.bulkPut(seed.longTasks);
      await db.subTasks.bulkPut(seed.subTasks);
      await db.dayLogs.bulkPut(seed.dayLogs);
      await db.weeks.bulkPut(seed.weeks);
      await db.focusSessions.bulkPut(seed.focusSessions);
    });
  }
  const meta = await db.meta.get('clockOffsetDays');
  clockOffsetDays = Number(meta?.value) || 0;
}

export async function init(): Promise<void> {
  if (initialized) return;
  await ensureClock();
  installStampHook();
  await ensureSeeded();
  initialized = true;
}

export async function reset(): Promise<void> {
  setStampingEnabled(false);
  try {
    await db.transaction('rw', db.tables, async () => {
      await Promise.all(db.tables.map((t) => t.clear()));
    });
  } finally {
    setStampingEnabled(true);
  }
  clockOffsetDays = 0;
  resetSyncState();
  await ensureClock();
  await ensureSeeded();
}

/* ---------------- settings ---------------- */

export async function getSettings(): Promise<Settings> {
  const row = await db.settings.get('main');
  return { ...DEFAULT_SETTINGS, ...(row?.value || {}) };
}

export async function patchSettings(patch: Partial<Settings>): Promise<Settings> {
  const cur = await getSettings();
  const next = { ...cur, ...patch };
  await db.settings.put({ key: 'main', value: next });
  return next;
}

/* ---------------- raw table readers ---------------- */

export const getTasks = () => db.tasks.toArray();
export const getRoutines = () => db.routines.toArray();
export const getCheckins = () => db.checkins.toArray();
export const getLongTasks = () => db.longTasks.toArray();
export const getSubTasks = () => db.subTasks.toArray();
export const getFocusSessions = () => db.focusSessions.toArray();
export const getWeeks = () => db.weeks.toArray();

export const liveTasks = async () => (await db.tasks.toArray()).filter((t) => !t.deletedAt);
export const liveRoutines = async () => (await db.routines.toArray()).filter((r) => !r.archivedAt);
export const liveLongTasks = async () => (await db.longTasks.toArray()).filter((l) => !l.deletedAt);
export const liveSubTasks = async () => (await db.subTasks.toArray()).filter((s) => !s.deletedAt);

export async function taskById(id: string): Promise<Task | undefined> {
  return db.tasks.get(id);
}
export async function routineById(id: string): Promise<Routine | undefined> {
  return db.routines.get(id);
}
export async function longById(id: string): Promise<LongTask | undefined> {
  return db.longTasks.get(id);
}
export async function subTaskById(id: string): Promise<SubTask | undefined> {
  return db.subTasks.get(id);
}
export async function dayLog(dateKey: string): Promise<DayLog | undefined> {
  return db.dayLogs.get(dateKey);
}
export async function weekRecord(wk: string): Promise<WeekRecord | undefined> {
  return db.weeks.get(wk);
}
export async function checkinOf(routineId: string, dateKey: string): Promise<Checkin | undefined> {
  return db.checkins.where('[routineId+date]').equals([routineId, dateKey]).first();
}

export async function linkedTaskForSub(subId: string): Promise<Task | null> {
  const t = await db.tasks.where('subTaskId').equals(subId).filter((x) => !x.deletedAt).first();
  return t || null;
}

/* ---------------- derived queries ---------------- */

export async function tasksOnDay(dateKey: string): Promise<Task[]> {
  return tasksOn(await liveTasks(), dateKey);
}
export async function tasksInWeek(wk: string): Promise<Task[]> {
  return tasksInWeekMetric(await liveTasks(), wk);
}
export async function overdueList(): Promise<Task[]> {
  return overdueTasks(await liveTasks(), todayKey());
}
export async function inboxList(): Promise<Task[]> {
  return inboxTasks(await liveTasks());
}
export async function doneOnDay(dateKey: string): Promise<Task[]> {
  return doneTasksOn(await liveTasks(), dateKey);
}

export async function routinesOnDay(dateKey: string, opts?: { includeAchieved?: boolean }): Promise<Routine[]> {
  const [routines, checkins] = await Promise.all([liveRoutines(), getCheckins()]);
  return routinesOn(routines, checkins, dateKey, currentWeekKey(), todayKey(), opts);
}
export async function routinesAchieved(): Promise<Routine[]> {
  const [routines, checkins] = await Promise.all([liveRoutines(), getCheckins()]);
  const today = todayKey();
  return routines
    .filter((r) => routineVisibleOn(r, today))
    .filter((r) => {
      if (r.schedule.type !== 'timesPerWeek') return false;
      const st = routineWeekStat(r, currentWeekKey(), checkins, currentWeekKey(), today);
      return st.done >= (Number(r.schedule.times) || 3);
    });
}

export async function routineWeekStatFor(r: Routine, wk: string) {
  const checkins = await getCheckins();
  return routineWeekStat(r, wk, checkins, currentWeekKey(), todayKey());
}
export async function routineStreakFor(r: Routine): Promise<number> {
  const checkins = await getCheckins();
  return routineStreak(r, checkins, todayKey());
}

export async function focusDayStats(dateKey: string) {
  return focusStatsOn(await getFocusSessions(), dateKey);
}
export async function focusWeekStats(wk: string) {
  return focusStatsInWeek(await getFocusSessions(), wk);
}

export async function longProgressFor(lt: LongTask): Promise<number> {
  return longProgress(lt, await getSubTasks());
}
export async function subProgressFor(ltId: string) {
  return subProgress(ltId, await getSubTasks());
}

export async function computeWeekMetrics(wk: string): Promise<WeekMetrics> {
  const [tasks, routines, checkins, subTasks, focusSessions, weeks] = await Promise.all([
    getTasks(), getRoutines(), getCheckins(), getSubTasks(), getFocusSessions(), getWeeks(),
  ]);
  return weekMetrics(wk, { tasks, routines, checkins, subTasks, focusSessions, weeks }, currentWeekKey(), todayKey());
}

/* ---------------- mutations: tasks ---------------- */

export async function addTask(fields: Partial<Task> & { title: string }): Promise<Task | null> {
  const title = String(fields.title || '').trim();
  if (!title) return null;
  const t: Task = {
    id: uid('t'), note: '', status: 'todo', plannedDate: todayKey(), priority: 0,
    tags: [], estimateMin: 0, longTaskId: null, subTaskId: null, sortKey: String(Date.now()),
    createdAt: nowISO(), completedAt: null, deletedAt: null,
    ...fields,
    title,
  };
  await db.tasks.put(t);
  return t;
}

export async function updateTask(id: string, patch: Partial<Task>): Promise<Task | undefined> {
  const t = await taskById(id);
  if (!t) return undefined;
  Object.assign(t, patch);
  if (t.subTaskId) {
    const s = await subTaskById(t.subTaskId);
    if (s && !s.deletedAt) {
      if ('plannedDate' in patch) s.dueDate = t.plannedDate || null;
      if ('note' in patch) s.note = t.note || '';
      await db.subTasks.put(s);
    }
  }
  await db.tasks.put(t);
  return t;
}

export async function deleteTask(id: string): Promise<Task | undefined> {
  const t = await taskById(id);
  if (!t) return undefined;
  // 行动任务与子任务是同一件事：删除任务时，长期任务中的对应子任务一并软删除，
  // 避免「今天/本周删了任务，长期任务里还留着子任务」的不一致。
  if (t.subTaskId) {
    const s = await subTaskById(t.subTaskId);
    if (s && !s.deletedAt) {
      s.deletedAt = nowISO();
      await db.subTasks.put(s);
    }
  }
  t.deletedAt = nowISO();
  await db.tasks.put(t);
  return t;
}

export async function unlinkTask(id: string): Promise<{ task: Task; removedSubtask: SubTask | null } | null> {
  const t = await taskById(id);
  if (!t) return null;
  let removed: SubTask | null = null;
  if (t.subTaskId) {
    const s = await subTaskById(t.subTaskId);
    if (s && !s.deletedAt && s.linkCreated) {
      s.deletedAt = nowISO();
      await db.subTasks.put(s);
      removed = s;
    }
  }
  t.longTaskId = null;
  t.subTaskId = null;
  await db.tasks.put(t);
  return { task: t, removedSubtask: removed };
}

export async function restoreTask(id: string): Promise<Task | undefined> {
  const t = await taskById(id);
  if (!t) return undefined;
  t.deletedAt = null;
  await db.tasks.put(t);
  // 撤销删除时，连同当时一并删除的长期任务子任务一起恢复。
  if (t.subTaskId) {
    const s = await subTaskById(t.subTaskId);
    if (s && s.deletedAt) {
      s.deletedAt = null;
      await db.subTasks.put(s);
    }
  }
  return t;
}

export async function toggleTask(id: string): Promise<Task | undefined> {
  const t = await taskById(id);
  if (!t) return undefined;
  const complete = t.status !== 'done';
  t.status = complete ? 'done' : 'todo';
  t.completedAt = complete ? nowISO() : null;
  if (t.subTaskId) {
    const s = await subTaskById(t.subTaskId);
    if (s && !s.deletedAt) {
      s.status = complete ? 'done' : 'todo';
      s.completedAt = complete ? nowISO() : null;
      await db.subTasks.put(s);
    }
  }
  await db.tasks.put(t);
  return t;
}

/* ---------------- mutations: routines/checkins ---------------- */

export async function toggleCheckin(routineId: string, dateKey: string) {
  const existing = await checkinOf(routineId, dateKey);
  if (existing) {
    await db.checkins.delete(existing.id);
    return { removed: existing };
  }
  const c: Checkin = { id: uid('c'), routineId, date: dateKey, status: 'done', createdAt: nowISO() };
  await db.checkins.put(c);
  return { added: c };
}

export async function skipRoutine(routineId: string, dateKey: string) {
  const existing = await checkinOf(routineId, dateKey);
  if (existing && existing.status === 'skipped') {
    await db.checkins.delete(existing.id);
    return { removed: existing };
  }
  if (existing) {
    existing.status = 'skipped';
    await db.checkins.put(existing);
  } else {
    await db.checkins.put({ id: uid('c'), routineId, date: dateKey, status: 'skipped', createdAt: nowISO() });
  }
  return {};
}

export function validateRoutine(f: Routine): string {
  if (!String(f.title || '').trim()) return '先给它起个名字';
  if (f.schedule.type === 'weekly' && (!f.schedule.days || !f.schedule.days.length)) return '每周节律至少要选一天';
  if (f.schedule.type === 'timesPerWeek' && !(Number(f.schedule.times) >= 1 && Number(f.schedule.times) <= 7)) return '每周次数需在 1–7 之间';
  if (f.startDate && f.endDate && f.endDate < f.startDate) return '开始日期不能晚于结束日期';
  return '';
}

export async function addRoutine(fields: Partial<Routine> & { title: string }) {
  const r: Routine = {
    id: uid('r'), icon: '✅', schedule: { type: 'daily' }, timeSlot: 'anytime',
    startDate: todayKey(), endDate: null, sortKey: 'r' + Date.now(), archivedAt: null,
    ...fields,
    title: String(fields.title || '').trim(),
  };
  const err = validateRoutine(r);
  if (err) return { ok: false as const, reason: err };
  await db.routines.put(r);
  return { ok: true as const, routine: r };
}

export async function updateRoutine(id: string, patch: Partial<Routine>) {
  const r = await routineById(id);
  if (!r) return { ok: false as const, reason: '没有找到这条节律' };
  const next: Routine = { ...r, ...patch, title: String((patch.title ?? r.title) || '').trim() };
  const err = validateRoutine(next);
  if (err) return { ok: false as const, reason: err };
  await db.routines.put(next);
  return { ok: true as const, routine: next };
}

export async function archiveRoutine(id: string): Promise<Routine | undefined> {
  const r = await routineById(id);
  if (!r) return undefined;
  r.archivedAt = nowISO();
  await db.routines.put(r);
  return r;
}

export async function restoreRoutine(id: string): Promise<Routine | undefined> {
  const r = await routineById(id);
  if (!r) return undefined;
  r.archivedAt = null;
  await db.routines.put(r);
  return r;
}

/* ---------------- mutations: focus ---------------- */

export async function setFocus(dateKey: string, text: string): Promise<void> {
  const trimmed = String(text || '');
  if (!trimmed) {
    await db.dayLogs.delete(dateKey);
    return;
  }
  const existing = (await dayLog(dateKey)) || { date: dateKey, focusText: '', note: '' };
  existing.focusText = trimmed;
  await db.dayLogs.put(existing);
}

export async function recordFocus(o: {
  date?: string; taskId?: string | null; routineId?: string | null;
  startedAt?: string; endedAt?: string; plannedMin?: number; actualMin?: number;
}): Promise<FocusSession> {
  const minutes = Math.max(1, Math.round(Number(o.actualMin) || 0));
  const f: FocusSession = {
    id: uid('fs'),
    date: o.date || todayKey(),
    taskId: o.taskId || null,
    routineId: o.routineId || null,
    startedAt: o.startedAt || nowISO(),
    endedAt: o.endedAt || nowISO(),
    plannedMin: Number(o.plannedMin) || 25,
    actualMin: minutes,
    status: 'completed',
    createdAt: nowISO(),
  };
  await db.focusSessions.put(f);
  return f;
}

/* ---------------- mutations: long tasks / subtasks ---------------- */

export async function addLongTask(fields: Partial<LongTask> & { title: string }): Promise<LongTask | null> {
  const title = String(fields.title || '').trim();
  if (!title) return null;
  const lt: LongTask = {
    id: uid('lt'), description: '', motivation: '', startDate: todayKey(),
    targetDate: null, status: 'active', progressMode: 'auto', manualProgress: 0,
    color: '#2f6b5a', createdAt: nowISO(), deletedAt: null,
    ...fields,
    title,
  };
  await db.longTasks.put(lt);
  return lt;
}

export async function updateLongTask(id: string, patch: Partial<LongTask>): Promise<LongTask | undefined> {
  const lt = await longById(id);
  if (!lt) return undefined;
  Object.assign(lt, patch);
  await db.longTasks.put(lt);
  return lt;
}

export async function deleteLongTask(id: string): Promise<LongTask | undefined> {
  const lt = await longById(id);
  if (!lt) return undefined;
  lt.deletedAt = nowISO();
  await db.longTasks.put(lt);
  const subs = await db.subTasks.where('longTaskId').equals(id).toArray();
  for (const s of subs) {
    if (!s.deletedAt) {
      s.deletedAt = nowISO();
      await db.subTasks.put(s);
    }
  }
  const tasks = await db.tasks.where('longTaskId').equals(id).toArray();
  for (const t of tasks) {
    if (!t.deletedAt) {
      t.longTaskId = null;
      t.subTaskId = null;
      await db.tasks.put(t);
    }
  }
  return lt;
}

export async function addSubTask(
  ltId: string,
  title: string,
  opts?: Partial<SubTask>,
  createTask = false,
): Promise<SubTask | null> {
  const trimmed = String(title || '').trim();
  if (!trimmed) return null;
  const s: SubTask = {
    id: uid('s'), longTaskId: ltId, status: 'todo', dueDate: null,
    weight: 1, sortKey: String(Date.now()), completedAt: null, deletedAt: null,
    note: '', linkCreated: false,
    ...opts,
    title: trimmed,
  };
  await db.subTasks.put(s);
  const lt = await longById(ltId);
  if (lt && lt.status === 'done') {
    lt.status = 'active';
    await db.longTasks.put(lt);
  }
  // 在长期任务页新建子任务时，自动派生一条行动任务（默认落在截止日，无截止日则落在今天），
  // 使其同步出现在「今天」与「本周」的行动清单里；标题/日期/描述/完成状态仍双向同步。
  if (createTask) await ensureTaskForSub(s);
  return s;
}

async function ensureTaskForSub(s: SubTask): Promise<Task | null> {
  const existing = await linkedTaskForSub(s.id);
  if (existing) return existing;
  return addTask({
    title: s.title,
    plannedDate: s.dueDate || todayKey(),
    longTaskId: s.longTaskId,
    subTaskId: s.id,
    note: s.note || '',
    origin: 'auto',
  });
}

export async function toggleSubTask(id: string): Promise<SubTask | undefined> {
  const s = await subTaskById(id);
  if (!s) return undefined;
  const complete = s.status !== 'done';
  s.status = complete ? 'done' : 'todo';
  s.completedAt = complete ? nowISO() : null;
  await db.subTasks.put(s);
  const tasks = await db.tasks.where('subTaskId').equals(id).toArray();
  for (const t of tasks) {
    if (!t.deletedAt) {
      t.status = s.status;
      t.completedAt = s.completedAt;
      await db.tasks.put(t);
    }
  }
  return s;
}

export async function updateSubTask(id: string, patch: Partial<SubTask>): Promise<SubTask | undefined> {
  const s = await subTaskById(id);
  if (!s) return undefined;
  Object.assign(s, patch);
  if ('dueDate' in patch) {
    s.dueDate = patch.dueDate || null;
    const tasks = await db.tasks.where('subTaskId').equals(id).toArray();
    for (const t of tasks) {
      if (!t.deletedAt) {
        t.plannedDate = s.dueDate;
        await db.tasks.put(t);
      }
    }
  }
  if ('note' in patch) {
    const tasks = await db.tasks.where('subTaskId').equals(id).toArray();
    for (const t of tasks) {
      if (!t.deletedAt) {
        t.note = patch.note || '';
        await db.tasks.put(t);
      }
    }
  }
  await db.subTasks.put(s);
  return s;
}

export async function deleteSubTask(id: string): Promise<{ subtask: SubTask; removedTasks: number } | undefined> {
  const s = await subTaskById(id);
  if (!s || s.deletedAt) return undefined;
  const now = nowISO();
  s.deletedAt = now;
  await db.subTasks.put(s);
  // 子任务与行动任务是同一件事的两面：删除子任务时，已链接的任务一并软删除，
  // 保证「长期任务 / 今天 / 本周」三处状态一致；任务上的关联字段保留，
  // 便于 restoreTask 撤销时把子任务一起恢复。
  const tasks = await db.tasks.where('subTaskId').equals(id).toArray();
  let removedTasks = 0;
  for (const t of tasks) {
    if (!t.deletedAt) {
      t.deletedAt = now;
      await db.tasks.put(t);
      removedTasks += 1;
    }
  }
  return { subtask: s, removedTasks };
}

export async function addSubtaskToToday(ltId: string, subId: string) {
  const existing = await linkedTaskForSub(subId);
  if (existing) return { duplicate: true };
  const s = await subTaskById(subId);
  if (!s || s.deletedAt) return null;
  const t = await addTask({
    title: s.title, plannedDate: todayKey(), priority: 1, tags: [],
    longTaskId: ltId, subTaskId: subId, note: '来自长期任务', origin: 'join',
  });
  return { task: t };
}

/**
 * 撤销「加入今日」：移除由子任务派生的行动任务，但保留子任务本身。
 * 仅对派生的任务（origin=join/auto 或备注为「来自长期任务」）生效，
 * 避免误删用户自己创建后手动链接的任务（那种情况用「取消链接」）。
 */
export async function unjoinSubtask(subId: string): Promise<Task | null> {
  const s = await subTaskById(subId);
  if (!s || s.deletedAt) return null;
  const t = await linkedTaskForSub(subId);
  if (!t) return null;
  const derived = t.origin === 'join' || t.origin === 'auto' || t.note === '来自长期任务';
  if (!derived) return null;
  t.deletedAt = nowISO();
  await db.tasks.put(t);
  return t;
}

/* ---------------- mutations: weeks ---------------- */

export async function ensureWeek(wk: string): Promise<WeekRecord> {
  const existing = await weekRecord(wk);
  if (existing) return existing;
  const prevKey = weekKeyAdd(wk, -1);
  const prev = await weekRecord(prevKey);
  const rec: WeekRecord = {
    weekKey: wk,
    planText: prev?.nextPlanText ? String(prev.nextPlanText).trim() : '',
    planSourceWeek: prev ? prevKey : null,
    planFrozenAt: `${weekStartOfKey(wk)}T00:00:00`,
    planState: 'frozen',
    reviewStatus: 'none',
    review: { q1: '', q2: '', q3: '', q4: '', blockers: [], rating: 0, reviewedAt: null },
    nextPlanText: '',
    sealed: false,
  };
  await db.weeks.put(rec);
  if (prev && !prev.sealed) {
    prev.sealed = true;
    await db.weeks.put(prev);
  }
  return rec;
}

export async function saveReview(wk: string, patch: Partial<WeekRecord['review']>): Promise<WeekRecord | undefined> {
  const rec = await weekRecord(wk);
  if (!rec) return undefined;
  rec.review = { ...rec.review, ...patch };
  if (rec.reviewStatus !== 'done') rec.reviewStatus = 'draft';
  await db.weeks.put(rec);
  return rec;
}

export async function completeReview(wk: string): Promise<{ ok: boolean; reason?: string }> {
  const rec = await weekRecord(wk);
  if (!rec) return { ok: false, reason: 'missing' };
  if (!String(rec.review.q1 || '').trim()) return { ok: false, reason: 'q1' };
  if (!String(rec.review.q4 || '').trim()) return { ok: false, reason: 'q4' };
  rec.reviewStatus = 'done';
  rec.review.reviewedAt = nowISO();
  await db.weeks.put(rec);
  return { ok: true };
}

export async function reopenReview(wk: string): Promise<WeekRecord | undefined> {
  const rec = await weekRecord(wk);
  if (!rec) return undefined;
  rec.reviewStatus = 'draft';
  await db.weeks.put(rec);
  return rec;
}

export async function saveNextPlan(wk: string, text: string): Promise<WeekRecord | undefined> {
  const rec = await weekRecord(wk);
  if (!rec) return undefined;
  if (rec.sealed && wk < currentWeekKey()) return undefined;
  if (rec.sealed) rec.sealed = false;
  rec.nextPlanText = String(text || '');
  await db.weeks.put(rec);
  return rec;
}

export async function setWeekPlan(wk: string, text: string): Promise<{ ok: boolean; reason?: string }> {
  const rec = await weekRecord(wk);
  if (!rec || rec.planState === 'frozen') return { ok: false, reason: 'frozen' };
  rec.planText = text;
  await db.weeks.put(rec);
  return { ok: true };
}

/* ---------------- demo time travel (tests only) ---------------- */

export async function advanceWeek(delta: number): Promise<string> {
  clockOffsetDays += delta * 7;
  await db.meta.put({ key: 'clockOffsetDays', value: clockOffsetDays });
  if (delta > 0) await ensureWeek(currentWeekKey());
  const cur = await weekRecord(currentWeekKey());
  if (cur) {
    cur.sealed = false;
    await db.weeks.put(cur);
  }
  return currentWeekKey();
}

export async function resetClock(): Promise<void> {
  clockOffsetDays = 0;
  await db.meta.put({ key: 'clockOffsetDays', value: 0 });
  const cur = await weekRecord(currentWeekKey());
  if (cur) {
    cur.sealed = false;
    await db.weeks.put(cur);
  }
}

/* ---------------- export / import ---------------- */

export async function exportData() {
  const [tasks, routines, checkins, longTasks, subTasks, dayLogs, focusSessions, weeks, settings] = await Promise.all([
    getTasks(), getRoutines(), getCheckins(), getLongTasks(), getSubTasks(),
    db.dayLogs.toArray(), getFocusSessions(), getWeeks(), getSettings(),
  ]);
  return {
    schemaVersion: 2,
    exportedAt: nowISO(),
    app: 'weekloop',
    data: { tasks, routines, checkins, longTasks, subTasks, dayLogs, focusSessions, weeks, settings },
  };
}

export async function importData(obj: any): Promise<{ ok: boolean; reason?: string; counts?: { tasks: number; weeks: number } }> {
  if (!obj || !obj.data || !Array.isArray(obj.data.tasks)) return { ok: false, reason: 'format' };
  const d = obj.data;
  const normalize = (key: string, fallback: unknown[]) => (Array.isArray(d[key]) ? d[key] : fallback);
  const tasks = normalize('tasks', []);
  const routines = normalize('routines', []);
  const checkins = normalize('checkins', []);
  const longTasks = normalize('longTasks', []);
  const subTasks = normalize('subTasks', []);
  const dayLogs = normalize('dayLogs', []);
  const focusSessions = normalize('focusSessions', []);
  const weeks = normalize('weeks', []);
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(d.settings || {}) };

  // legacy linkCreated migration (same heuristic as prototype)
  for (const t of tasks) {
    if (!t.subTaskId) continue;
    const sub = subTasks.find((x: SubTask) => x.id === t.subTaskId);
    if (sub && sub.linkCreated === undefined) {
      sub.linkCreated = sub.title === t.title && sub.dueDate === t.plannedDate;
    }
  }
  // v1 → v2 migration: drop focusDone from dayLogs (FocusSession replaces it)
  for (const log of dayLogs) {
    delete (log as { focusDone?: unknown }).focusDone;
  }

  await db.transaction('rw', db.tables, async () => {
    await Promise.all([
      db.tasks.clear(), db.routines.clear(), db.checkins.clear(), db.longTasks.clear(),
      db.subTasks.clear(), db.dayLogs.clear(), db.weeks.clear(), db.focusSessions.clear(),
      db.settings.clear(), db.syncStamps.clear(),
    ]);
    await db.settings.put({ key: 'main', value: settings });
    await db.meta.put({ key: 'clockOffsetDays', value: 0 });
    await db.tasks.bulkPut(tasks);
    await db.routines.bulkPut(routines);
    await db.checkins.bulkPut(checkins);
    await db.longTasks.bulkPut(longTasks);
    await db.subTasks.bulkPut(subTasks);
    await db.dayLogs.bulkPut(dayLogs);
    await db.weeks.bulkPut(weeks);
    await db.focusSessions.bulkPut(focusSessions);
  });
  clockOffsetDays = 0;
  return { ok: true, counts: { tasks: tasks.length, weeks: weeks.length } };
}
