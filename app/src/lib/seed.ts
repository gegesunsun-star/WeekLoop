// Seed data for first launch (PRD §12.9 demo dataset). Ported from prototype/js/data.js.
import { keyAdd, weekStartKey, isoWeekKey, realTodayKey, uid } from './dates';
import type {
  Task, Routine, Checkin, LongTask, SubTask, DayLog, WeekRecord, FocusSession, Settings,
} from './types';

const nowISO = () => new Date().toISOString();

function mkTask(o: Partial<Task> & { title: string }): Task {
  return {
    id: uid('t'), note: '', status: 'todo', plannedDate: null, priority: 0,
    tags: [], estimateMin: 0, longTaskId: null, subTaskId: null, sortKey: String(Date.now()),
    createdAt: nowISO(), completedAt: null, deletedAt: null,
    ...o,
  };
}
function mkSub(o: Partial<SubTask> & { longTaskId: string; title: string }): SubTask {
  return {
    id: uid('s'), status: 'todo', dueDate: null, weight: 1,
    sortKey: String(Date.now()), completedAt: null, deletedAt: null, note: '', linkCreated: false,
    ...o,
  };
}

export interface SeedBundle {
  tasks: Task[];
  routines: Routine[];
  checkins: Checkin[];
  longTasks: LongTask[];
  subTasks: SubTask[];
  dayLogs: DayLog[];
  focusSessions: FocusSession[];
  weeks: WeekRecord[];
  settings: Settings;
}

export function buildSeed(today = realTodayKey()): SeedBundle {
  const t = today;
  const ws = weekStartKey(t);
  const prevWs = keyAdd(ws, -7);
  const prev2Ws = keyAdd(ws, -14);
  const prevKey = isoWeekKey(prevWs);
  const prev2Key = isoWeekKey(prev2Ws);
  const curKey = isoWeekKey(t);

  const tasks: Task[] = [
    mkTask({ title: '完成 PRD 评审', status: 'done', plannedDate: t, priority: 1, tags: ['工作'], estimateMin: 90, completedAt: `${t}T10:20:00` }),
    mkTask({ title: '搭建原型页面骨架', status: 'doing', plannedDate: t, priority: 1, tags: ['工作'], estimateMin: 120, note: '先跑通渲染与交互，再统一视觉。' }),
    mkTask({ title: '整理本周复盘素材', plannedDate: t, priority: 2, tags: ['工作'], estimateMin: 30 }),
    mkTask({ title: '给妈妈打电话', plannedDate: t, priority: 0, tags: ['生活'], estimateMin: 15 }),
    mkTask({ title: '回复设计稿意见', plannedDate: keyAdd(t, -1), priority: 1, tags: ['工作'], estimateMin: 20, note: '重点看空状态与错误提示。' }),
    mkTask({ title: '预约体检', plannedDate: keyAdd(t, -2), priority: 2, tags: ['生活'], estimateMin: 15 }),
    mkTask({ title: '评审会：动效方案', plannedDate: keyAdd(t, 1), priority: 1, tags: ['工作'], estimateMin: 60 }),
    mkTask({ title: '写周报', plannedDate: keyAdd(t, 2), priority: 2, tags: ['工作'], estimateMin: 45 }),
    mkTask({ title: '整理读书笔记', plannedDate: keyAdd(t, 3), priority: 3, tags: ['学习'], estimateMin: 30 }),
    mkTask({ title: '周末爬山', plannedDate: keyAdd(t, 5), priority: 0, tags: ['生活'] }),
    mkTask({ title: '研究 IndexedDB 的配额策略', priority: 3, tags: ['学习'] }),
    mkTask({ title: '完成 PRD 初稿', status: 'done', plannedDate: keyAdd(prevWs, 1), priority: 1, tags: ['工作'], estimateMin: 180, completedAt: `${prevWs}T18:00:00` }),
    mkTask({ title: '竞品调研', status: 'done', plannedDate: keyAdd(prevWs, 2), priority: 2, tags: ['学习'], estimateMin: 60, completedAt: `${prevWs}T21:00:00` }),
    mkTask({ title: '预约牙医', plannedDate: keyAdd(prevWs, 3), priority: 3, tags: ['生活'] }),
    mkTask({ title: '整理需求池', plannedDate: keyAdd(prevWs, 4), priority: 2, tags: ['工作'], estimateMin: 30 }),
    mkTask({ title: '准备评审材料', plannedDate: keyAdd(ws, 8), priority: 1, tags: ['工作'], estimateMin: 60 }),
  ];

  const routines: Routine[] = [
    { id: 'r_read', title: '晨间阅读', icon: '📖', schedule: { type: 'daily' }, timeSlot: 'morning', startDate: keyAdd(t, -30), endDate: null, sortKey: 'a', archivedAt: null },
    { id: 'r_listen', title: '英语听力 15 分钟', icon: '🎧', schedule: { type: 'daily' }, timeSlot: 'evening', startDate: keyAdd(t, -30), endDate: null, sortKey: 'b', archivedAt: null },
    { id: 'r_gym', title: '力量训练', icon: '🏋️', schedule: { type: 'weekly', days: [1, 3, 5] }, timeSlot: 'evening', startDate: keyAdd(t, -30), endDate: null, sortKey: 'c', archivedAt: null },
    { id: 'r_deep', title: '深度工作 2 小时', icon: '🧠', schedule: { type: 'timesPerWeek', times: 5 }, timeSlot: 'morning', startDate: keyAdd(t, -30), endDate: null, sortKey: 'd', archivedAt: null },
    { id: 'r_meditate', title: '冥想 10 分钟', icon: '🧘', schedule: { type: 'daily' }, timeSlot: 'anytime', startDate: keyAdd(t, -30), endDate: null, sortKey: 'e', archivedAt: null },
  ];

  const checkins: Checkin[] = [];
  const ck = (rid: string, key: string, status: 'done' | 'skipped' = 'done') =>
    checkins.push({ id: uid('c'), routineId: rid, date: key, status, createdAt: nowISO() });
  for (let i = 0; i < 7; i++) ck('r_read', keyAdd(t, -i));
  ck('r_listen', keyAdd(t, -1)); ck('r_listen', keyAdd(t, -2)); ck('r_listen', keyAdd(t, -3));
  if (keyAdd(ws, 0) <= t) ck('r_gym', keyAdd(ws, 0));
  if (keyAdd(ws, 0) <= t) ck('r_deep', keyAdd(ws, 0));
  if (keyAdd(ws, 1) <= t) ck('r_deep', keyAdd(ws, 1));
  if (keyAdd(t, -1) > ws) ck('r_meditate', keyAdd(t, -1), 'skipped');

  const longTasks: LongTask[] = [
    { id: 'lt_thesis', title: '写完毕业论文', description: '从选题到答辩的完整链路。', motivation: '顺利毕业，也想证明自己能啃硬骨头。', startDate: keyAdd(t, -40), targetDate: keyAdd(t, 150), status: 'active', progressMode: 'auto', manualProgress: 0, color: '#2f6b5a', createdAt: nowISO(), deletedAt: null },
    { id: 'lt_portfolio', title: '打造个人作品集', description: '把散落的项目整理成可展示的案例。', motivation: '换个更自由的工作方式。', startDate: keyAdd(t, -10), targetDate: keyAdd(t, 90), status: 'active', progressMode: 'auto', manualProgress: 0, color: '#3b6ea5', createdAt: nowISO(), deletedAt: null },
    { id: 'lt_half', title: '跑一次半马', description: '目标：无伤完赛。', motivation: '想在 40 岁前完成一次。', startDate: keyAdd(t, -5), targetDate: keyAdd(t, 120), status: 'active', progressMode: 'auto', manualProgress: 0, color: '#a86a16', createdAt: nowISO(), deletedAt: null },
    { id: 'lt_ts', title: '系统学习 TypeScript', description: '补齐类型系统与工程化。', motivation: '写出更可靠的前端代码。', startDate: keyAdd(t, -60), targetDate: keyAdd(t, 30), status: 'paused', progressMode: 'manual', manualProgress: 40, color: '#7a5aa6', createdAt: nowISO(), deletedAt: null },
    { id: 'lt_books', title: '读完 12 本书', description: '每月一本，非虚构为主。', motivation: '保持输入。', startDate: keyAdd(t, -300), targetDate: keyAdd(t, -10), status: 'done', progressMode: 'auto', manualProgress: 100, color: '#5c636b', createdAt: nowISO(), deletedAt: null },
  ];

  const subTasks: SubTask[] = [
    mkSub({ longTaskId: 'lt_thesis', title: '确定选题', status: 'done', dueDate: keyAdd(t, -20), weight: 1, completedAt: `${keyAdd(t, -18)}T20:00:00` }),
    mkSub({ longTaskId: 'lt_thesis', title: '文献综述', status: 'done', dueDate: keyAdd(t, -6), weight: 2, completedAt: `${keyAdd(t, -4)}T22:00:00` }),
    mkSub({ longTaskId: 'lt_thesis', title: '开题报告', dueDate: keyAdd(t, 10), weight: 2 }),
    mkSub({ longTaskId: 'lt_thesis', title: '完成初稿', dueDate: keyAdd(t, 60), weight: 3 }),
    mkSub({ longTaskId: 'lt_thesis', title: '预答辩与定稿', dueDate: keyAdd(t, 140), weight: 1 }),
    mkSub({ longTaskId: 'lt_portfolio', title: '梳理项目清单', status: 'done', dueDate: keyAdd(t, -2), weight: 1, completedAt: `${keyAdd(t, -3)}T21:00:00` }),
    mkSub({ longTaskId: 'lt_portfolio', title: '重做首页', dueDate: keyAdd(t, 20), weight: 2 }),
    mkSub({ longTaskId: 'lt_portfolio', title: '写 3 篇 case study', dueDate: keyAdd(t, 60), weight: 3 }),
    mkSub({ longTaskId: 'lt_half', title: '制定 12 周训练计划', dueDate: keyAdd(t, 3), weight: 1 }),
    mkSub({ longTaskId: 'lt_half', title: '每周 3 次跑步', dueDate: keyAdd(t, 60), weight: 2 }),
    mkSub({ longTaskId: 'lt_half', title: '跑一次 10km', dueDate: keyAdd(t, 45), weight: 1 }),
    mkSub({ longTaskId: 'lt_half', title: '半马比赛', dueDate: keyAdd(t, 120), weight: 2 }),
    mkSub({ longTaskId: 'lt_books', title: '《深度工作》', status: 'done', weight: 1, completedAt: `${keyAdd(t, -100)}T20:00:00` }),
    mkSub({ longTaskId: 'lt_books', title: '《卡片笔记写作法》', status: 'done', weight: 1, completedAt: `${keyAdd(t, -60)}T20:00:00` }),
    mkSub({ longTaskId: 'lt_books', title: '《周计划》', status: 'done', weight: 1, completedAt: `${keyAdd(t, -20)}T20:00:00` }),
  ];

  const weeks: WeekRecord[] = [
    {
      weekKey: prev2Key, planText: '完成需求梳理\n搭好本地数据层', planSourceWeek: null,
      planFrozenAt: `${prev2Ws}T00:00:00`, planState: 'frozen', reviewStatus: 'done',
      review: { q1: '把需求收敛成 12 条规则。', q2: '数据层低估了迁移成本。', q3: '先写状态机再写页面，返工少。', q4: '每天先做最重要的那件事。', blockers: ['时间'], rating: 4, reviewedAt: `${prev2Ws}T21:00:00` },
      nextPlanText: '完成 PRD 初稿并评审\n恢复每周三次运动', sealed: true,
    },
    {
      weekKey: prevKey, planText: '完成 PRD 初稿并评审\n恢复每周三次运动', planSourceWeek: prev2Key,
      planFrozenAt: `${prevWs}T00:00:00`, planState: 'frozen', reviewStatus: 'done',
      review: { q1: 'PRD 初稿完成，评审通过。', q2: '原型启动比预期晚两天。', q3: '把「下周计划」写成可验收的结果，比写愿望有用。', q4: '每天先推进原型，再处理杂事。', blockers: ['时间', '计划过大'], rating: 4, reviewedAt: `${keyAdd(prevWs, 6)}T21:30:00` },
      nextPlanText: '完成 PRD 评审并定稿\n原型覆盖今天 / 本周 / 长期三页\n恢复每周三次运动', sealed: true,
    },
    {
      weekKey: curKey, planText: '完成 PRD 评审并定稿\n原型覆盖今天 / 本周 / 长期三页\n恢复每周三次运动', planSourceWeek: prevKey,
      planFrozenAt: `${ws}T00:00:00`, planState: 'frozen', reviewStatus: 'draft',
      review: { q1: 'PRD 定稿，今天页雏形出来了。', q2: '节律打卡断了两天，晚上时间被会议挤占。', q3: '', q4: '', blockers: ['时间'], rating: 4, reviewedAt: null },
      nextPlanText: '', sealed: false,
    },
  ];

  const dayLogs: DayLog[] = [
    { date: t, focusText: '把今天页的交互骨架跑通，再谈视觉。', note: '' },
    { date: keyAdd(t, -1), focusText: '把 PRD 的验收标准补齐。', note: '' },
  ];

  const focusSessions: FocusSession[] = [
    { id: 'fs_seed1', date: t, taskId: tasks[1].id, routineId: null, startedAt: `${t}T09:00:00`, endedAt: `${t}T09:25:00`, plannedMin: 25, actualMin: 25, status: 'completed', createdAt: nowISO() },
    { id: 'fs_seed2', date: t, taskId: null, routineId: null, startedAt: `${t}T10:00:00`, endedAt: `${t}T10:20:00`, plannedMin: 25, actualMin: 20, status: 'completed', createdAt: nowISO() },
  ];

  const settings: Settings = { theme: 'auto', font: 'md', motion: true, userName: 'George', prompts: [], focusDefaultMin: 25, focusSound: true };

  return { tasks, routines, checkins, longTasks, subTasks, dayLogs, focusSessions, weeks, settings };
}
