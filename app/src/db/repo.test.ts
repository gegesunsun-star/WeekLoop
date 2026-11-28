import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import {
  reset, todayKey, currentWeekKey, computeWeekMetrics,
  addTask, updateTask, toggleTask, deleteTask, unlinkTask, restoreTask, taskById,
  addRoutine, updateRoutine, archiveRoutine, restoreRoutine, validateRoutine,
  toggleCheckin, skipRoutine, checkinOf,
  setFocus, dayLog, recordFocus, focusDayStats, focusWeekStats,
  addLongTask, updateLongTask, deleteLongTask, addSubTask, toggleSubTask, updateSubTask, longById, longProgressFor,
  addSubtaskToToday, unjoinSubtask, linkedTaskForSub, subTaskById, deleteSubTask, tasksOnDay, tasksInWeek,
  ensureWeek, weekRecord, saveReview, completeReview, reopenReview, saveNextPlan, setWeekPlan,
  exportData, importData, getTasks, getSubTasks,
} from './repo';
import { weekKeyAdd, keyAdd } from '../lib/dates';

beforeEach(async () => {
  await reset();
});

describe('任务：创建与完成（AC-A01/A03/A05/A07/A10）', () => {
  it('AC-A01 addTask 保存解析字段', async () => {
    const t = await addTask({ title: '交房租', plannedDate: '2026-11-24', priority: 2, tags: ['生活'], estimateMin: 10 });
    expect(t).not.toBeNull();
    expect(t!.title).toBe('交房租');
    expect(t!.plannedDate).toBe('2026-11-24');
    expect(t!.priority).toBe(2);
    expect(t!.tags).toEqual(['生活']);
    expect(t!.estimateMin).toBe(10);
  });

  it('AC-A03 未来 plannedDate 只出现在对应日期', async () => {
    await addTask({ title: '未来任务', plannedDate: '2026-11-25' });
    const all = await getTasks();
    expect(all.some((t) => t.title === '未来任务' && t.plannedDate === '2026-11-25')).toBe(true);
    // 投影：同一条记录按 plannedDate 查询，不复制
    const dups = all.filter((t) => t.title === '未来任务');
    expect(dups.length).toBe(1);
  });

  it('AC-A07 标题含数字不受影响', async () => {
    const t = await addTask({ title: '找老王聊 3 个问题', plannedDate: '2026-11-23' });
    expect(t!.title).toBe('找老王聊 3 个问题');
    expect(t!.plannedDate).toBe('2026-11-23');
  });

  it('AC-A05 toggleTask 完成并计入周完成数', async () => {
    const cur = currentWeekKey();
    const t = await addTask({ title: '写方案', plannedDate: todayKey() });
    const before = await computeWeekMetrics(cur);
    await toggleTask(t!.id);
    const after = await computeWeekMetrics(cur);
    expect((await taskById(t!.id))!.status).toBe('done');
    expect(after.done).toBe(before.done + 1);
    // 再点取消
    await toggleTask(t!.id);
    expect((await taskById(t!.id))!.status).toBe('todo');
  });

  it('AC-A10 deleteTask 软删除', async () => {
    const t = await addTask({ title: '临时任务' });
    await deleteTask(t!.id);
    expect((await taskById(t!.id))!.deletedAt).not.toBeNull();
    await restoreTask(t!.id);
    expect((await taskById(t!.id))!.deletedAt).toBeNull();
  });
});

describe('链接长期任务（AC-A15–A20, AC-L04–L07）', () => {
  it('AC-A15 新建子任务链接，保留任务卡片并同步 note', async () => {
    const lt = await addLongTask({ title: '写完毕业论文' });
    const task = await addTask({ title: '给妈妈打电话', note: '周末前回电' });
    const sub = await addSubTask(lt!.id, task!.title, { note: task!.note, linkCreated: true, dueDate: task!.plannedDate });
    await updateTask(task!.id, { longTaskId: lt!.id, subTaskId: sub!.id });
    const t = await taskById(task!.id);
    const s = await subTaskById(sub!.id);
    expect(t!.longTaskId).toBe(lt!.id);
    expect(t!.subTaskId).toBe(sub!.id);
    expect(t!.deletedAt).toBeNull(); // 卡片保留
    expect(s!.linkCreated).toBe(true);
    expect(s!.note).toBe('周末前回电');
  });

  it('AC-A16 日期与描述双向同步', async () => {
    const lt = await addLongTask({ title: '作品集' });
    const task = await addTask({ title: '整理作品', plannedDate: '2026-11-23', note: '初稿' });
    const sub = await addSubTask(lt!.id, task!.title, { linkCreated: true, dueDate: task!.plannedDate, note: task!.note });
    await updateTask(task!.id, { longTaskId: lt!.id, subTaskId: sub!.id });
    // 任务改期 → 子任务 dueDate
    await updateTask(task!.id, { plannedDate: '2026-11-24' });
    expect((await subTaskById(sub!.id))!.dueDate).toBe('2026-11-24');
    // 子任务改期 → 任务 plannedDate
    await updateSubTask(sub!.id, { dueDate: '2026-11-26' });
    expect((await taskById(task!.id))!.plannedDate).toBe('2026-11-26');
    // 任务改描述 → 子任务 note
    await updateTask(task!.id, { note: '周三前回电' });
    expect((await subTaskById(sub!.id))!.note).toBe('周三前回电');
  });

  it('AC-A17 完成状态双向同步', async () => {
    const lt = await addLongTask({ title: '半马' });
    const task = await addTask({ title: '报名' });
    const sub = await addSubTask(lt!.id, task!.title, { linkCreated: true });
    await updateTask(task!.id, { longTaskId: lt!.id, subTaskId: sub!.id });
    await toggleTask(task!.id);
    expect((await subTaskById(sub!.id))!.status).toBe('done');
    await toggleSubTask(sub!.id);
    expect((await taskById(task!.id))!.status).toBe('todo');
  });

  it('AC-A18 linkedTaskForSub 返回关联任务', async () => {
    const lt = await addLongTask({ title: '作品集' });
    const task = await addTask({ title: '给妈妈打电话' });
    const sub = await addSubTask(lt!.id, '开题报告');
    await updateTask(task!.id, { longTaskId: lt!.id, subTaskId: sub!.id });
    const linked = await linkedTaskForSub(sub!.id);
    expect(linked!.id).toBe(task!.id);
  });

  it('AC-A19 取消链接并删除自动创建的子任务', async () => {
    const lt = await addLongTask({ title: '写完毕业论文' });
    const task = await addTask({ title: '整理文献' });
    const sub = await addSubTask(lt!.id, task!.title, { linkCreated: true });
    await updateTask(task!.id, { longTaskId: lt!.id, subTaskId: sub!.id });
    const res = await unlinkTask(task!.id);
    expect(res!.removedSubtask!.id).toBe(sub!.id);
    expect((await subTaskById(sub!.id))!.deletedAt).not.toBeNull();
    expect((await taskById(task!.id))!.longTaskId).toBeNull();
    expect((await taskById(task!.id))!.deletedAt).toBeNull();
  });

  it('AC-A20 取消已有子任务链接时保留子任务', async () => {
    const lt = await addLongTask({ title: '作品集' });
    const task = await addTask({ title: '给妈妈打电话' });
    const sub = await addSubTask(lt!.id, '开题报告'); // linkCreated=false（已有）
    await updateTask(task!.id, { longTaskId: lt!.id, subTaskId: sub!.id });
    const res = await unlinkTask(task!.id);
    expect(res!.removedSubtask).toBeNull();
    expect((await subTaskById(sub!.id))!.deletedAt).toBeNull();
    expect((await taskById(task!.id))!.longTaskId).toBeNull();
  });

  it('AC-A21 删除关联行动任务时一并删除长期任务子任务（撤销恢复）', async () => {
    const lt = await addLongTask({ title: '删除联动' });
    const sub = await addSubTask(lt!.id, '联动子任务');
    const task = await addTask({ title: '联动任务' });
    await updateTask(task!.id, { longTaskId: lt!.id, subTaskId: sub!.id });
    await deleteTask(task!.id);
    expect((await subTaskById(sub!.id))!.deletedAt).not.toBeNull();
    // 撤销删除：任务与子任务一起恢复
    await restoreTask(task!.id);
    expect((await subTaskById(sub!.id))!.deletedAt).toBeNull();
    expect((await taskById(task!.id))!.deletedAt).toBeNull();
  });

  it('AC-L04 加入今日创建关联任务并去重', async () => {
    const lt = await addLongTask({ title: '写完毕业论文' });
    const sub = await addSubTask(lt!.id, '写开题报告');
    const r1 = await addSubtaskToToday(lt!.id, sub!.id);
    expect(r1).toHaveProperty('task');
    const r2 = await addSubtaskToToday(lt!.id, sub!.id);
    expect(r2).toEqual({ duplicate: true });
    // 完成关联任务 → 子任务自动完成
    await toggleTask((r1 as any).task.id);
    expect((await subTaskById(sub!.id))!.status).toBe('done');
  });

  it('AC-L05 直接完成子任务不计入周完成率', async () => {
    const lt = await addLongTask({ title: '作品集' });
    const sub = await addSubTask(lt!.id, '直接完成');
    const cur = currentWeekKey();
    const before = await computeWeekMetrics(cur);
    await toggleSubTask(sub!.id);
    const after = await computeWeekMetrics(cur);
    expect(after.done).toBe(before.done); // 子任务本身不计入周完成数
  });

  it('AC-L06 删除长期任务级联软删除子任务并解除关联', async () => {
    const lt = await addLongTask({ title: '临时项目' });
    const sub = await addSubTask(lt!.id, '子任务');
    const task = await addTask({ title: '关联任务' });
    await updateTask(task!.id, { longTaskId: lt!.id, subTaskId: sub!.id });
    await deleteLongTask(lt!.id);
    expect((await subTaskById(sub!.id))!.deletedAt).not.toBeNull();
    const t = await taskById(task!.id);
    expect(t!.longTaskId).toBeNull();
    expect(t!.subTaskId).toBeNull();
    expect(t!.deletedAt).toBeNull(); // 任务保留
  });

  it('AC-L02/L03 加权进度', async () => {
    const lt = await addLongTask({ title: '加权项目' });
    const s1 = await addSubTask(lt!.id, '权重2', { weight: 2 });
    await addSubTask(lt!.id, '权重1', { weight: 1 });
    await addSubTask(lt!.id, '权重1b', { weight: 1 });
    await toggleSubTask(s1!.id); // 完成权重 2 的那个 → 2/4 = 50%
    const subs = (await getSubTasks()).filter((s) => s.longTaskId === lt!.id && !s.deletedAt);
    const total = subs.reduce((n, s) => n + s.weight, 0);
    const done = subs.filter((s) => s.status === 'done').reduce((n, s) => n + s.weight, 0);
    expect(Math.round((done / total) * 100)).toBe(50);
  });

  it('AC-L 子任务权重与日期可编辑（updateSubTask）', async () => {
    const lt = await addLongTask({ title: '权重日期编辑' });
    const s = await addSubTask(lt!.id, '子任务', { weight: 1, dueDate: null });
    await updateSubTask(s!.id, { weight: 5, dueDate: '2026-12-01' });
    const after = await subTaskById(s!.id);
    expect(after!.weight).toBe(5);
    expect(after!.dueDate).toBe('2026-12-01');
  });

  it('AC-L 长期任务页新建子任务自动派生行动任务（同步到 今天/本周）', async () => {
    const lt = await addLongTask({ title: '同步验证' });
    const s = await addSubTask(lt!.id, '学习第 1 章', { weight: 2, dueDate: todayKey() }, true);
    const linked = await linkedTaskForSub(s!.id);
    expect(linked).toBeTruthy();
    expect(linked!.plannedDate).toBe(todayKey());
    expect(linked!.longTaskId).toBe(lt!.id);
    expect(linked!.subTaskId).toBe(s!.id);
    // 出现在今天的行动清单
    expect((await tasksOnDay(todayKey())).some((t) => t.subTaskId === s!.id)).toBe(true);
    // 出现在本周行动清单
    expect((await tasksInWeek(currentWeekKey())).some((t) => t.subTaskId === s!.id)).toBe(true);
    // 截止日落在未来则同步到对应日期，且不重复派生
    const s2 = await addSubTask(lt!.id, '学习第 2 章', { dueDate: '2026-12-01' }, true);
    const linked2 = await linkedTaskForSub(s2!.id);
    expect(linked2!.plannedDate).toBe('2026-12-01');
    expect((await getTasks()).filter((t) => t.subTaskId === s2!.id)).toHaveLength(1);
  });
});

describe('删除子任务（AC-L09）', () => {
  it('删除子任务 → 关联行动任务一并删除', async () => {
    const lt = await addLongTask({ title: '论文', targetDate: '2027-04-23' });
    const s = await addSubTask(lt!.id, '写开题报告', { dueDate: todayKey() }, true);
    const t = await linkedTaskForSub(s!.id);
    expect(t).toBeTruthy();
    const r = await deleteSubTask(s!.id);
    expect(r?.removedTasks).toBe(1);
    expect((await subTaskById(s!.id))!.deletedAt).toBeTruthy();
    expect((await taskById(t!.id))!.deletedAt).toBeTruthy();
    expect(await linkedTaskForSub(s!.id)).toBeNull();
    const today = await tasksOnDay(todayKey());
    expect(today.some((x) => x.id === t!.id)).toBe(false);
  });

  it('无关联的删除子任务不影响其他任务', async () => {
    const lt = await addLongTask({ title: '作品集' });
    const s = await addSubTask(lt!.id, '整理案例', {});
    const other = await addTask({ title: '无关任务' });
    const r = await deleteSubTask(s!.id);
    expect(r?.removedTasks).toBe(0);
    expect((await taskById(other!.id))!.deletedAt).toBeFalsy();
  });
});

describe('撤销加入今日（AC-L10）', () => {
  it('加入今日 → 撤销 → 任务移除、子任务保留、可重新加入', async () => {
    const lt = await addLongTask({ title: '论文' });
    const s = await addSubTask(lt!.id, '读文献', {});
    const r = await addSubtaskToToday(lt!.id, s!.id);
    const t = (r as { task: { id: string; origin?: string } }).task;
    expect(t.origin).toBe('join');
    expect((await tasksOnDay(todayKey())).some((x) => x.id === t.id)).toBe(true);
    const removed = await unjoinSubtask(s!.id);
    expect(removed!.id).toBe(t.id);
    expect((await taskById(t.id))!.deletedAt).toBeTruthy();
    expect((await subTaskById(s!.id))!.deletedAt).toBeFalsy();
    expect((await tasksOnDay(todayKey())).some((x) => x.id === t.id)).toBe(false);
    const again = await addSubtaskToToday(lt!.id, s!.id);
    expect('task' in again).toBe(true);
  });

  it('手动链接的任务不会被「撤销加入」误删', async () => {
    const lt = await addLongTask({ title: '作品集' });
    const s = await addSubTask(lt!.id, '整理', {});
    const t = await addTask({ title: '用户自己建的任务' });
    await updateTask(t!.id, { longTaskId: lt!.id, subTaskId: s!.id, origin: 'link' });
    expect(await unjoinSubtask(s!.id)).toBeNull();
    expect((await taskById(t!.id))!.deletedAt).toBeFalsy();
  });
});

describe('每日节律（AC-R01–R10）', () => {
  it('AC-R01/R02 打卡与取消', async () => {
    const r = await addRoutine({ title: '晨间阅读', schedule: { type: 'daily' } });
    const cur = currentWeekKey();
    await toggleCheckin(r.routine!.id, todayKey());
    expect((await checkinOf(r.routine!.id, todayKey()))!.status).toBe('done');
    // 本周进度含本次打卡
    const m = await computeWeekMetrics(cur);
    expect(m.routineDone).toBeGreaterThanOrEqual(1);
    await toggleCheckin(r.routine!.id, todayKey());
    expect(await checkinOf(r.routine!.id, todayKey())).toBeUndefined();
  });

  it('AC-R05 跳过不计入达成率', async () => {
    const r = await addRoutine({ title: '冥想', schedule: { type: 'daily' } });
    const cur = currentWeekKey();
    const before = await computeWeekMetrics(cur);
    await skipRoutine(r.routine!.id, todayKey());
    const after = await computeWeekMetrics(cur);
    expect((await checkinOf(r.routine!.id, todayKey()))!.status).toBe('skipped');
    // 跳过应计入分母但不计入分子 → routineDone 不变
    expect(after.routineDone).toBe(before.routineDone);
  });

  it('AC-R07 addRoutine 校验与保存', async () => {
    const r = await addRoutine({ title: '拉伸 10 分钟', schedule: { type: 'daily' } });
    expect(r.ok).toBe(true);
    expect(r.routine!.title).toBe('拉伸 10 分钟');
  });

  it('AC-R08 updateRoutine 修改周期', async () => {
    const r = await addRoutine({ title: '力量训练', schedule: { type: 'weekly', days: [1, 3, 5] } });
    const res = await updateRoutine(r.routine!.id, { schedule: { type: 'weekly', days: [2, 4] } });
    expect(res.ok).toBe(true);
    expect((res as any).routine.schedule.days).toEqual([2, 4]);
  });

  it('AC-R09 archiveRoutine/restoreRoutine 保留历史', async () => {
    const r = await addRoutine({ title: '晨间阅读', schedule: { type: 'daily' } });
    await toggleCheckin(r.routine!.id, todayKey());
    await archiveRoutine(r.routine!.id);
    expect((await db.routines.get(r.routine!.id))!.archivedAt).not.toBeNull();
    await restoreRoutine(r.routine!.id);
    expect((await db.routines.get(r.routine!.id))!.archivedAt).toBeNull();
    expect(await checkinOf(r.routine!.id, todayKey())).toBeDefined(); // 打卡保留
  });

  it('AC-R10 校验：开始日期晚于结束日期', async () => {
    const r = await addRoutine({ title: '校验', schedule: { type: 'daily' }, startDate: '2026-11-25', endDate: '2026-11-20' });
    expect(r.ok).toBe(false);
    expect((r as any).reason).toBe('开始日期不能晚于结束日期');
  });

  it('validateRoutine 覆盖各类校验信息', () => {
    expect(validateRoutine({ title: ' ', icon: '', schedule: { type: 'daily' }, timeSlot: 'anytime', startDate: null, endDate: null, sortKey: '', archivedAt: null } as any)).toBe('先给它起个名字');
    expect(validateRoutine({ title: 'x', icon: '', schedule: { type: 'weekly', days: [] }, timeSlot: 'anytime', startDate: null, endDate: null, sortKey: '', archivedAt: null } as any)).toBe('每周节律至少要选一天');
    expect(validateRoutine({ title: 'x', icon: '', schedule: { type: 'timesPerWeek', times: 9 }, timeSlot: 'anytime', startDate: null, endDate: null, sortKey: '', archivedAt: null } as any)).toBe('每周次数需在 1–7 之间');
  });
});

describe('本周：物化/冻结/复盘（AC-W03–W08, AC-W15）', () => {
  function rec(wk: string, over: Record<string, unknown> = {}): any {
    return {
      weekKey: wk, planText: '', planSourceWeek: null, planFrozenAt: `${wk}T00:00:00`,
      planState: 'frozen', reviewStatus: 'none',
      review: { q1: '', q2: '', q3: '', q4: '', blockers: [], rating: 0, reviewedAt: null },
      nextPlanText: '', sealed: false, ...over,
    };
  }

  it('AC-W03 ensureWeek 复制上周下周计划并封存', async () => {
    await db.weeks.clear();
    const cur = '2026-W48';
    const prev = weekKeyAdd(cur, -1);
    await db.weeks.put(rec(prev, { nextPlanText: '完成评审' }));
    await ensureWeek(cur);
    const w = await weekRecord(cur);
    expect(w!.planText).toBe('完成评审');
    expect(w!.planSourceWeek).toBe(prev);
    expect((await weekRecord(prev))!.sealed).toBe(true);
  });

  it('AC-W04 冻结后 setWeekPlan 拒绝', async () => {
    await db.weeks.clear();
    const cur = '2026-W48';
    await ensureWeek(cur);
    const res = await setWeekPlan(cur, 'x');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('frozen');
  });

  it('AC-W05 历史封存周 saveNextPlan 拒绝', async () => {
    await db.weeks.clear();
    const cur = '2026-W48';
    const prev = weekKeyAdd(cur, -1);
    await db.weeks.put(rec(prev, { sealed: true }));
    const res = await saveNextPlan(prev, '不能改');
    expect(res).toBeUndefined();
  });

  it('AC-W06/W07/W08 复盘门槛与重开', async () => {
    await db.weeks.clear();
    const cur = '2026-W48';
    await ensureWeek(cur);
    // W07 缺 q1/q4 阻止
    await saveReview(cur, { q2: '卡在时间', q3: '学到了节奏' });
    let r = await completeReview(cur);
    expect(r.ok).toBe(false);
    // W06 填齐后完成
    await saveReview(cur, { q1: '做成了原型', q4: '下周要早睡' });
    r = await completeReview(cur);
    expect(r.ok).toBe(true);
    expect((await weekRecord(cur))!.reviewStatus).toBe('done');
    // W08 重新打开
    await reopenReview(cur);
    expect((await weekRecord(cur))!.reviewStatus).toBe('draft');
  });

  it('AC-W15 回到本周后下周计划可编辑', async () => {
    await db.weeks.clear();
    const cur = '2026-W48';
    await ensureWeek(cur);
    // 当前周（未封存）可编辑
    const res = await saveNextPlan(cur, '下周读两本书');
    expect(res).toBeDefined();
    expect((await weekRecord(cur))!.nextPlanText).toBe('下周读两本书');
  });
});

describe('聚焦与番茄（AC-T02/T03, AC-T08–T10, AC-W14）', () => {
  it('AC-T02 setFocus 持久化', async () => {
    await setFocus('2026-11-23', '完成原型');
    expect((await dayLog('2026-11-23'))!.focusText).toBe('完成原型');
  });

  it('AC-T03 不同日期独立记录', async () => {
    await setFocus('2026-11-23', 'A');
    await setFocus('2026-11-24', 'B');
    expect((await dayLog('2026-11-23'))!.focusText).toBe('A');
    expect((await dayLog('2026-11-24'))!.focusText).toBe('B');
  });

  it('AC-T09 recordFocus 完成会话 actualMin', async () => {
    const f = await recordFocus({ date: '2026-11-23', plannedMin: 25, actualMin: 25 });
    expect(f.status).toBe('completed');
    expect(f.actualMin).toBe(25);
    const stats = await focusDayStats('2026-11-23');
    expect(stats.count).toBeGreaterThanOrEqual(1);
    expect(stats.minutes).toBeGreaterThanOrEqual(25);
  });

  it('AC-T10 recordFocus 绑定任务', async () => {
    const t = await addTask({ title: '写方案' });
    const f = await recordFocus({ date: '2026-11-23', taskId: t!.id, plannedMin: 15, actualMin: 5 });
    expect(f.taskId).toBe(t!.id);
    expect(f.actualMin).toBe(5);
    // 任务不被自动完成
    expect((await taskById(t!.id))!.status).toBe('todo');
  });

  it('AC-W14 focusWeekStats 汇总本周专注', async () => {
    await recordFocus({ date: '2026-11-23', actualMin: 25, plannedMin: 25 });
    await recordFocus({ date: '2026-11-24', actualMin: 20, plannedMin: 25 });
    const stats = await focusWeekStats('2026-W48');
    expect(stats.minutes).toBeGreaterThanOrEqual(45);
    expect(stats.count).toBeGreaterThanOrEqual(2);
  });
});

describe('导出导入与迁移（AC-D03, AC-D06）', () => {
  it('AC-D03 导出导入往返一致', async () => {
    await addTask({ title: '往返任务', note: 'note' });
    await setFocus('2026-11-23', '聚焦');
    await recordFocus({ date: '2026-11-23', actualMin: 25 });
    const exp = await exportData();
    expect(exp.schemaVersion).toBe(2);
    expect(exp.data.settings).toBeDefined();
    const taskCount = (await getTasks()).length;
    // 清空后导入
    await db.transaction('rw', db.tables, async () => {
      await Promise.all(db.tables.map((t) => t.clear()));
    });
    const res = await importData(exp);
    expect(res.ok).toBe(true);
    expect(res.counts!.tasks).toBe(taskCount);
    expect((await getTasks()).some((t) => t.title === '往返任务')).toBe(true);
  });

  it('AC-D06 v1 迁移：丢弃 focusDone，补 focusSessions', async () => {
    const v1 = {
      schemaVersion: 1,
      data: {
        tasks: [{ id: 't1', title: '旧任务', note: '', status: 'todo', plannedDate: null, priority: 0, tags: [], estimateMin: 0, longTaskId: null, subTaskId: null, sortKey: '', createdAt: 'x', completedAt: null, deletedAt: null }],
        routines: [], checkins: [], longTasks: [], subTasks: [],
        dayLogs: [{ date: '2026-11-23', focusText: '旧聚焦', focusDone: true }],
        weeks: [], settings: { theme: 'light' },
      },
    };
    const res = await importData(v1);
    expect(res.ok).toBe(true);
    const logs = await db.dayLogs.toArray();
    expect(logs[0]).not.toHaveProperty('focusDone');
    expect(logs[0].focusText).toBe('旧聚焦');
  });
});

describe('补充验收项（AC-T01/R04/A04/A11/A12/L01/L07）', () => {
  it('AC-T01 空聚焦不写入 dayLog', async () => {
    await setFocus(todayKey(), '');
    expect(await dayLog(todayKey())).toBeUndefined();
    await setFocus(todayKey(), '今天的目标');
    expect((await dayLog(todayKey()))!.focusText).toBe('今天的目标');
  });

  it('AC-R04 指定日期打卡（本周补打卡）', async () => {
    const r = await addRoutine({ title: '晨读', schedule: { type: 'daily' } });
    const tue = keyAdd(todayKey(), 1); // 本周内的非今天日期
    await toggleCheckin(r.routine!.id, tue);
    expect((await checkinOf(r.routine!.id, tue))!.status).toBe('done');
  });

  it('AC-A04 逾期任务移到今天', async () => {
    const t = await addTask({ title: '逾期任务', plannedDate: keyAdd(todayKey(), -1) });
    expect((await taskById(t!.id))!.plannedDate).toBe(keyAdd(todayKey(), -1));
    await updateTask(t!.id, { plannedDate: todayKey() });
    expect((await taskById(t!.id))!.plannedDate).toBe(todayKey());
  });

  it('AC-A11 补充描述保存与清空', async () => {
    const t = await addTask({ title: '写方案' });
    await updateTask(t!.id, { note: '第一行\n第二行' });
    expect((await taskById(t!.id))!.note).toBe('第一行\n第二行');
    await updateTask(t!.id, { note: '' });
    expect((await taskById(t!.id))!.note).toBe('');
  });

  it('AC-A12 描述 500 字不影响指标', async () => {
    const t = await addTask({ title: '任务' });
    await updateTask(t!.id, { note: 'x'.repeat(500) });
    expect((await taskById(t!.id))!.note.length).toBe(500);
    const m = await computeWeekMetrics(currentWeekKey());
    expect(m.total).toBeGreaterThanOrEqual(1);
  });

  it('AC-L01 新建长期任务进度 0%', async () => {
    const lt = await addLongTask({ title: '写完毕业论文', targetDate: '2027-05-01' });
    expect(await longProgressFor(lt!)).toBe(0);
  });

  it('AC-L07 标记完成 → 进度 100%', async () => {
    const lt = await addLongTask({ title: '长期任务' });
    await addSubTask(lt!.id, '未完成子任务');
    await updateLongTask(lt!.id, { status: 'done' });
    expect((await longById(lt!.id))!.status).toBe('done');
    expect(await longProgressFor((await longById(lt!.id))!)).toBe(100);
  });
});
