// Pure metric/query functions over entity arrays (single source, PRD §6.2).
import { clamp, weekDays, weekKeyAdd, isoWeekKey, daysBetween, dow, keyAdd } from './dates';
import type {
  Task, Routine, Checkin, LongTask, SubTask, FocusSession, WeekRecord, WeekMetrics,
} from './types';

export function sortTasks(list: Task[]): Task[] {
  return list.slice().sort((a, b) => {
    const ra = a.priority === 0 ? 9 : a.priority;
    const rb = b.priority === 0 ? 9 : b.priority;
    if (ra !== rb) return ra - rb;
    return String(a.createdAt).localeCompare(String(b.createdAt));
  });
}

export function liveTasks(tasks: Task[]): Task[] {
  return tasks.filter((t) => !t.deletedAt);
}

export function tasksOn(tasks: Task[], dateKey: string): Task[] {
  return sortTasks(liveTasks(tasks).filter((t) => t.plannedDate === dateKey && t.status !== 'cancelled'));
}

export function tasksInWeek(tasks: Task[], wk: string): Task[] {
  const days = weekDays(wk);
  return liveTasks(tasks).filter(
    (t) => t.plannedDate && t.plannedDate >= days[0] && t.plannedDate <= days[6] && t.status !== 'cancelled',
  );
}

export function overdueTasks(tasks: Task[], today: string): Task[] {
  return sortTasks(
    liveTasks(tasks).filter((x) => x.plannedDate && x.plannedDate < today && (x.status === 'todo' || x.status === 'doing')),
  );
}

export function inboxTasks(tasks: Task[]): Task[] {
  return sortTasks(liveTasks(tasks).filter((x) => !x.plannedDate && x.status !== 'done'));
}

export function doneTasksOn(tasks: Task[], dateKey: string): Task[] {
  return liveTasks(tasks)
    .filter((x) => x.plannedDate === dateKey && x.status === 'done')
    .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));
}

export function longProgress(lt: LongTask, subs: SubTask[]): number {
  if (!lt) return 0;
  if (lt.status === 'done') return 100;
  if (lt.progressMode === 'manual') return clamp(Number(lt.manualProgress) || 0, 0, 100);
  const list = subs.filter((s) => s.longTaskId === lt.id && !s.deletedAt);
  const total = list.reduce((s, x) => s + (Number(x.weight) || 1), 0);
  if (!total) return 0;
  const done = list.reduce((s, x) => s + (x.status === 'done' ? Number(x.weight) || 1 : 0), 0);
  return Math.round((done / total) * 100);
}

export function subProgress(ltId: string, subs: SubTask[]): { done: number; total: number } {
  const list = subs.filter((s) => s.longTaskId === ltId && !s.deletedAt);
  return { done: list.filter((s) => s.status === 'done').length, total: list.length };
}

export function routineEligibleDays(r: Routine, wk: string): string[] {
  return weekDays(wk).filter((d, i) => {
    if (r.startDate && d < r.startDate) return false;
    if (r.endDate && d > r.endDate) return false;
    if (r.schedule.type === 'daily') return true;
    if (r.schedule.type === 'weekly') return r.schedule.days.indexOf(i + 1) >= 0;
    return false;
  });
}

export function routineTargetInWeek(r: Routine, wk: string): number {
  if (r.schedule.type === 'timesPerWeek') return Number(r.schedule.times) || 3;
  return routineEligibleDays(r, wk).length;
}

export function routineExpectedInWeek(r: Routine, wk: string, currentWeek: string, today: string): number {
  if (wk !== currentWeek) return routineTargetInWeek(r, wk);
  if (r.schedule.type === 'timesPerWeek') {
    const elapsed = clamp(daysBetween(weekDays(wk)[0], today) + 1, 0, 7);
    return Math.min(Number(r.schedule.times) || 3, elapsed);
  }
  return routineEligibleDays(r, wk).filter((d) => d <= today).length;
}

export interface RoutineWeekStat {
  done: number;
  skipped: number;
  target: number;
  expected: number;
  rate: number | null;
}

export function routineWeekStat(r: Routine, wk: string, checkins: Checkin[], currentWeek: string, today: string): RoutineWeekStat {
  const days = weekDays(wk);
  const cs = checkins.filter((c) => c.routineId === r.id && c.date >= days[0] && c.date <= days[6]);
  const done = cs.filter((c) => c.status === 'done').length;
  const skipped = cs.filter((c) => c.status === 'skipped').length;
  const target = routineTargetInWeek(r, wk);
  const expected = routineExpectedInWeek(r, wk, currentWeek, today);
  const denom = Math.max(expected - Math.min(skipped, expected), 0);
  const rate = denom > 0 ? Math.round((Math.min(done, denom) / denom) * 100) : null;
  return { done, skipped, target, expected, rate };
}

export function routineStreak(r: Routine, checkins: Checkin[], today: string): number {
  let k = today;
  let n = 0;
  const find = (routineId: string, date: string) => checkins.find((c) => c.routineId === routineId && c.date === date);
  if (!find(r.id, k) || find(r.id, k)!.status !== 'done') k = keyAdd(k, -1);
  let guard = 0;
  while (guard++ < 400) {
    const c = find(r.id, k);
    if (!c || c.status !== 'done') break;
    n++;
    k = keyAdd(k, -1);
  }
  return n;
}

export function routineVisibleOn(r: Routine, dateKey: string): boolean {
  if (r.startDate && dateKey < r.startDate) return false;
  if (r.endDate && dateKey > r.endDate) return false;
  if (r.schedule.type === 'weekly') {
    const d = dow(dateKey) || 7;
    return r.schedule.days.indexOf(d) >= 0;
  }
  return true;
}

export function routinesOn(routines: Routine[], checkins: Checkin[], dateKey: string, currentWeek: string, today: string, opts?: { includeAchieved?: boolean }): Routine[] {
  const wk = isoWeekKey(dateKey);
  return routines
    .filter((r) => !r.archivedAt && routineVisibleOn(r, dateKey))
    .filter((r) => {
      if (r.schedule.type !== 'timesPerWeek') return true;
      if (opts?.includeAchieved) return true;
      const st = routineWeekStat(r, wk, checkins, currentWeek, today);
      return st.done < (Number(r.schedule.times) || 3);
    });
}

export function focusStatsOn(sessions: FocusSession[], dateKey: string) {
  const list = sessions.filter((f) => f.date === dateKey && f.status === 'completed');
  return {
    count: list.length,
    minutes: list.reduce((a, f) => a + (Number(f.actualMin) || 0), 0),
    sessions: list,
  };
}

export function focusStatsInWeek(sessions: FocusSession[], wk: string) {
  const days = weekDays(wk);
  const list = sessions.filter((f) => f.status === 'completed' && f.date >= days[0] && f.date <= days[6]);
  return {
    count: list.length,
    minutes: list.reduce((a, f) => a + (Number(f.actualMin) || 0), 0),
    sessions: list,
  };
}

export function weekMetrics(
  wk: string,
  data: { tasks: Task[]; routines: Routine[]; checkins: Checkin[]; subTasks: SubTask[]; focusSessions: FocusSession[]; weeks: WeekRecord[] },
  currentWeek: string,
  today: string,
): WeekMetrics {
  const days = weekDays(wk);
  const start = days[0];
  const end = days[6];
  const list = tasksInWeek(data.tasks, wk);
  const done = list.filter((t) => t.status === 'done');
  const isPast = wk < currentWeek;
  const overdue = list.filter((t) => (t.status === 'done' ? false : isPast ? true : t.plannedDate! < today));

  const fs = focusStatsInWeek(data.focusSessions, wk);
  let rTotal = 0;
  let rExpected = 0;
  let rDone = 0;
  let rSkip = 0;
  const activeRoutines = data.routines.filter((r) => !r.archivedAt);
  activeRoutines.forEach((r) => {
    const st = routineWeekStat(r, wk, data.checkins, currentWeek, today);
    rTotal += st.target;
    rExpected += st.expected;
    rDone += Math.min(st.done, st.expected);
    rSkip += st.skipped;
  });
  const rDenom = Math.max(rExpected - rSkip, 0);
  const routineRate = rDenom > 0 ? Math.round((rDone / rDenom) * 100) : null;

  const perDay = days.map((d) => {
    const dayTasks = list.filter((t) => t.plannedDate === d);
    return { key: d, count: dayTasks.filter((t) => t.status === 'done').length, planned: dayTasks.length };
  });

  let streak = 0;
  let k = wk;
  if (k === currentWeek && !(data.weeks.find((w) => w.weekKey === k)?.reviewStatus === 'done')) k = weekKeyAdd(k, -1);
  while (data.weeks.find((w) => w.weekKey === k)?.reviewStatus === 'done') {
    streak++;
    k = weekKeyAdd(k, -1);
  }

  const advancedSet = new Set<string>();
  data.subTasks.forEach((s) => {
    if (s.status !== 'done' || !s.completedAt || s.deletedAt) return;
    const ck = String(s.completedAt).slice(0, 10);
    if (ck >= start && ck <= end) advancedSet.add(s.longTaskId);
  });

  return {
    weekKey: wk,
    start,
    end,
    total: list.length,
    done: done.length,
    rate: list.length ? Math.round((done.length / list.length) * 100) : null,
    overdue: overdue.length,
    routineRate,
    routineDone: rDone,
    routineTarget: rTotal,
    routineExpected: rExpected,
    routineSkipped: rSkip,
    focusMinutes: fs.minutes,
    focusCount: fs.count,
    reviewStreak: streak,
    perDay,
    advanced: advancedSet.size,
    isCurrent: wk === currentWeek,
    isPast,
    isFuture: wk > currentWeek,
  };
}
