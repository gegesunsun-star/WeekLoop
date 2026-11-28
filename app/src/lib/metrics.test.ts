import { describe, it, expect } from 'vitest';
import {
  tasksInWeek, overdueTasks, sortTasks, longProgress, subProgress, weekMetrics,
  routineWeekStat, routineStreak, focusStatsInWeek, routineVisibleOn,
} from './metrics';
import type { Task, LongTask, SubTask, Routine, Checkin, FocusSession } from './types';

function task(partial: Partial<Task> & { id: string }): Task {
  return {
    title: 't', note: '', status: 'todo', plannedDate: null, priority: 0, tags: [], estimateMin: 0,
    longTaskId: null, subTaskId: null, sortKey: '', createdAt: '2026-11-23T00:00:00.000Z',
    completedAt: null, deletedAt: null,
    ...partial,
  };
}
function lt(partial: Partial<LongTask> & { id: string }): LongTask {
  return {
    title: 'l', description: '', motivation: '', startDate: '', targetDate: null, status: 'active',
    progressMode: 'auto', manualProgress: 0, color: '', createdAt: '', deletedAt: null,
    ...partial,
  };
}
function sub(partial: Partial<SubTask> & { id: string }): SubTask {
  return {
    longTaskId: '', title: 's', status: 'todo', dueDate: null, weight: 1, sortKey: '',
    completedAt: null, deletedAt: null, note: '', linkCreated: false,
    ...partial,
  };
}

describe('metrics', () => {
  it('tasksInWeek filters to the ISO week', () => {
    const tasks = [
      task({ id: 'a', plannedDate: '2026-11-23' }),
      task({ id: 'b', plannedDate: '2026-11-29' }),
      task({ id: 'c', plannedDate: '2026-11-30' }), // next week
      task({ id: 'd', plannedDate: '2026-11-23', deletedAt: 'x' }),
    ];
    expect(tasksInWeek(tasks, '2026-W48').map((t) => t.id).sort()).toEqual(['a', 'b']);
  });

  it('overdueTasks only todo/doing before today', () => {
    const tasks = [
      task({ id: 'a', plannedDate: '2026-11-20' }),
      task({ id: 'b', plannedDate: '2026-11-20', status: 'done' }),
      task({ id: 'c', plannedDate: '2026-11-24' }),
    ];
    expect(overdueTasks(tasks, '2026-11-23').map((t) => t.id)).toEqual(['a']);
  });

  it('sortTasks priority 1 highest, 0 last', () => {
    const tasks = [
      task({ id: 'p0', priority: 0 }),
      task({ id: 'p2', priority: 2 }),
      task({ id: 'p1', priority: 1 }),
    ];
    expect(sortTasks(tasks).map((t) => t.id)).toEqual(['p1', 'p2', 'p0']);
  });

  it('longProgress weighted', () => {
    const l = lt({ id: 'lt', progressMode: 'auto' });
    const subs = [
      sub({ id: 's1', longTaskId: 'lt', weight: 1, status: 'done' }),
      sub({ id: 's2', longTaskId: 'lt', weight: 2, status: 'todo' }),
      sub({ id: 's3', longTaskId: 'lt', weight: 3, status: 'todo' }),
    ];
    expect(longProgress(l, subs)).toBe(17); // 1/6
    expect(subProgress('lt', subs)).toEqual({ done: 1, total: 3 });
  });

  it('longProgress manual mode', () => {
    const l = lt({ id: 'lt', progressMode: 'manual', manualProgress: 40 });
    expect(longProgress(l, [sub({ id: 's1', longTaskId: 'lt' })])).toBe(40);
  });

  it('weekMetrics rate and overdue', () => {
    const tasks = [
      task({ id: 'a', plannedDate: '2026-11-23', status: 'done' }),
      task({ id: 'b', plannedDate: '2026-11-25' }),
      task({ id: 'c', plannedDate: '2026-11-24' }), // overdue (before today, still this week)
    ];
    const m = weekMetrics('2026-W48', { tasks, routines: [], checkins: [], subTasks: [], focusSessions: [], weeks: [] }, '2026-W48', '2026-11-25');
    expect(m.total).toBe(3);
    expect(m.done).toBe(1);
    expect(m.rate).toBe(33);
    expect(m.overdue).toBe(1);
  });

  it('AC-W09 完成率 75%', () => {
    const tasks = [
      task({ id: 'a', plannedDate: '2026-11-23', status: 'done' }),
      task({ id: 'b', plannedDate: '2026-11-24', status: 'done' }),
      task({ id: 'c', plannedDate: '2026-11-25', status: 'done' }),
      task({ id: 'd', plannedDate: '2026-11-26' }),
    ];
    const m = weekMetrics('2026-W48', { tasks, routines: [], checkins: [], subTasks: [], focusSessions: [], weeks: [] }, '2026-W48', '2026-11-27');
    expect(m.rate).toBe(75);
    expect(m.done).toBe(3);
    expect(m.total).toBe(4);
  });

  it('routineWeekStat 达标率与跳过口径', () => {
    const r: Routine = { id: 'r1', title: '晨读', icon: '', schedule: { type: 'daily' }, timeSlot: 'anytime', startDate: null, endDate: null, sortKey: '', archivedAt: null };
    // 周一：仅一次打卡，应做 1 天 → 100%
    const mon: Checkin[] = [
      { id: 'c1', routineId: 'r1', date: '2026-11-23', status: 'done', createdAt: '' },
    ];
    const st = routineWeekStat(r, '2026-W48', mon, '2026-W48', '2026-11-23');
    expect(st.done).toBe(1);
    expect(st.expected).toBe(1);
    expect(st.rate).toBe(100);
    // 周三：1 完成 + 1 跳过，应做 3 天 → (1)/(3-1)=50%
    const wed: Checkin[] = [
      { id: 'c1', routineId: 'r1', date: '2026-11-23', status: 'done', createdAt: '' },
      { id: 'c3', routineId: 'r1', date: '2026-11-25', status: 'skipped', createdAt: '' },
    ];
    const st3 = routineWeekStat(r, '2026-W48', wed, '2026-W48', '2026-11-25');
    expect(st3.expected).toBe(3);
    expect(st3.done).toBe(1);
    expect(st3.skipped).toBe(1);
    expect(st3.rate).toBe(50);
  });

  it('routineStreak 连续打卡', () => {
    const r: Routine = { id: 'r1', title: '', icon: '', schedule: { type: 'daily' }, timeSlot: 'anytime', startDate: null, endDate: null, sortKey: '', archivedAt: null };
    const checkins: Checkin[] = [
      { id: 'c1', routineId: 'r1', date: '2026-11-23', status: 'done', createdAt: '' },
      { id: 'c2', routineId: 'r1', date: '2026-11-22', status: 'done', createdAt: '' },
      { id: 'c3', routineId: 'r1', date: '2026-11-21', status: 'done', createdAt: '' },
    ];
    expect(routineStreak(r, checkins, '2026-11-23')).toBe(3);
  });

  it('AC-W14 focusStatsInWeek 汇总本周专注', () => {
    const sessions: FocusSession[] = [
      { id: 'f1', date: '2026-11-23', taskId: null, routineId: null, startedAt: '', endedAt: '', plannedMin: 25, actualMin: 25, status: 'completed', createdAt: '' },
      { id: 'f2', date: '2026-11-24', taskId: null, routineId: null, startedAt: '', endedAt: '', plannedMin: 25, actualMin: 20, status: 'completed', createdAt: '' },
      { id: 'f3', date: '2026-11-30', taskId: null, routineId: null, startedAt: '', endedAt: '', plannedMin: 25, actualMin: 30, status: 'completed', createdAt: '' }, // 下周，不计入
    ];
    const s = focusStatsInWeek(sessions, '2026-W48');
    expect(s.minutes).toBe(45);
    expect(s.count).toBe(2);
  });

  it('weekMetrics advanced 本周推进（子任务本周完成）', () => {
    const subs = [
      sub({ id: 's1', longTaskId: 'lt1', status: 'done', completedAt: '2026-11-25T10:00:00.000Z' }),
      sub({ id: 's2', longTaskId: 'lt1', status: 'done', completedAt: '2026-11-26T10:00:00.000Z' }),
      sub({ id: 's3', longTaskId: 'lt2', status: 'done', completedAt: '2026-11-27T10:00:00.000Z' }),
    ];
    const m = weekMetrics('2026-W48', { tasks: [], routines: [], checkins: [], subTasks: subs, focusSessions: [], weeks: [] }, '2026-W48', '2026-11-23');
    expect(m.advanced).toBe(2); // 两个不同长期任务本周有推进
  });

  it('routineVisibleOn 每周指定日 (AC-R03)', () => {
    const r: Routine = { id: 'r1', title: '力量训练', icon: '', schedule: { type: 'weekly', days: [1, 3, 5] }, timeSlot: 'anytime', startDate: null, endDate: null, sortKey: '', archivedAt: null };
    expect(routineVisibleOn(r, '2026-11-23')).toBe(true); // 周一
    expect(routineVisibleOn(r, '2026-11-24')).toBe(false); // 周二
    expect(routineVisibleOn(r, '2026-11-25')).toBe(true); // 周三
  });

  it('routineVisibleOn 适用日期 startDate/endDate (AC-R07/R10)', () => {
    const r: Routine = { id: 'r1', title: '', icon: '', schedule: { type: 'daily' }, timeSlot: 'anytime', startDate: '2026-11-24', endDate: '2026-11-26', sortKey: '', archivedAt: null };
    expect(routineVisibleOn(r, '2026-11-23')).toBe(false); // 早于开始
    expect(routineVisibleOn(r, '2026-11-24')).toBe(true);
    expect(routineVisibleOn(r, '2026-11-26')).toBe(true);
    expect(routineVisibleOn(r, '2026-11-27')).toBe(false); // 晚于结束
  });

  it('longProgress 标记完成后为 100% (AC-L07)', () => {
    const lt: LongTask = { id: 'lt1', title: '', description: '', motivation: '', startDate: null, targetDate: null, status: 'done', progressMode: 'auto', manualProgress: 0, color: '', createdAt: '', deletedAt: null };
    const subs = [
      sub({ id: 's1', longTaskId: 'lt1', status: 'todo' }),
      sub({ id: 's2', longTaskId: 'lt1', status: 'todo' }),
    ];
    expect(longProgress(lt, subs)).toBe(100);
  });
});
