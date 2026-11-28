/* WeekLoop prototype — domain + local store. No DOM. */
(function (global) {
  'use strict';
  var WL = (global.WL = global.WL || {});
  var U = WL.util;
  var STORAGE_KEY = 'weekloop.prototype.v1';

  var S = { data: null, clockOffsetDays: 0 };
  var hasLS = false;
  try { hasLS = typeof localStorage !== 'undefined' && !!localStorage; } catch (e) { hasLS = false; }

  function nowISO() { return new Date().toISOString(); }
  function today() { return U.keyAdd(U.realTodayKey(), S.data ? (S.data.clockOffsetDays || 0) : 0); }
  function currentWeek() { return U.isoWeekKey(today()); }

  /* ---------------- seed ---------------- */
  function seed() {
    var t = U.realTodayKey();
    var ws = U.weekStartKey(t);
    var prevWs = U.keyAdd(ws, -7), prev2Ws = U.keyAdd(ws, -14);
    var prevKey = U.isoWeekKey(prevWs), prev2Key = U.isoWeekKey(prev2Ws), curKey = U.isoWeekKey(t);

    function mkTask(o) {
      return Object.assign({
        id: U.uid('t'), title: '', note: '', status: 'todo', plannedDate: null, priority: 0,
        tags: [], estimateMin: 0, longTaskId: null, subTaskId: null, sortKey: String(Date.now()),
        createdAt: nowISO(), completedAt: null, deletedAt: null
      }, o);
    }
    function mkSub(o) {
      return Object.assign({
        id: U.uid('s'), longTaskId: '', title: '', status: 'todo', dueDate: null, weight: 1,
        sortKey: String(Date.now()), completedAt: null, deletedAt: null
      }, o);
    }

    var tasks = [
      mkTask({ title: '完成 PRD 评审', status: 'done', plannedDate: t, priority: 1, tags: ['工作'], estimateMin: 90, completedAt: t + 'T10:20:00' }),
      mkTask({ title: '搭建原型页面骨架', status: 'doing', plannedDate: t, priority: 1, tags: ['工作'], estimateMin: 120, note: '先跑通渲染与交互，再统一视觉。' }),
      mkTask({ title: '整理本周复盘素材', plannedDate: t, priority: 2, tags: ['工作'], estimateMin: 30 }),
      mkTask({ title: '给妈妈打电话', plannedDate: t, priority: 0, tags: ['生活'], estimateMin: 15 }),
      mkTask({ title: '回复设计稿意见', plannedDate: U.keyAdd(t, -1), priority: 1, tags: ['工作'], estimateMin: 20, note: '重点看空状态与错误提示。' }),
      mkTask({ title: '预约体检', plannedDate: U.keyAdd(t, -2), priority: 2, tags: ['生活'], estimateMin: 15 }),
      mkTask({ title: '评审会：动效方案', plannedDate: U.keyAdd(t, 1), priority: 1, tags: ['工作'], estimateMin: 60 }),
      mkTask({ title: '写周报', plannedDate: U.keyAdd(t, 2), priority: 2, tags: ['工作'], estimateMin: 45 }),
      mkTask({ title: '整理读书笔记', plannedDate: U.keyAdd(t, 3), priority: 3, tags: ['学习'], estimateMin: 30 }),
      mkTask({ title: '周末爬山', plannedDate: U.keyAdd(t, 5), priority: 0, tags: ['生活'] }),
      mkTask({ title: '研究 IndexedDB 的配额策略', priority: 3, tags: ['学习'] }),
      mkTask({ title: '完成 PRD 初稿', status: 'done', plannedDate: U.keyAdd(prevWs, 1), priority: 1, tags: ['工作'], estimateMin: 180, completedAt: prevWs + 'T18:00:00' }),
      mkTask({ title: '竞品调研', status: 'done', plannedDate: U.keyAdd(prevWs, 2), priority: 2, tags: ['学习'], estimateMin: 60, completedAt: prevWs + 'T21:00:00' }),
      mkTask({ title: '预约牙医', plannedDate: U.keyAdd(prevWs, 3), priority: 3, tags: ['生活'] }),
      mkTask({ title: '整理需求池', plannedDate: U.keyAdd(prevWs, 4), priority: 2, tags: ['工作'], estimateMin: 30 }),
      mkTask({ title: '准备评审材料', plannedDate: U.keyAdd(ws, 8), priority: 1, tags: ['工作'], estimateMin: 60 })
    ];

    var routines = [
      { id: 'r_read', title: '晨间阅读', icon: '📖', schedule: { type: 'daily' }, timeSlot: 'morning', startDate: U.keyAdd(t, -30), sortKey: 'a', archivedAt: null },
      { id: 'r_listen', title: '英语听力 15 分钟', icon: '🎧', schedule: { type: 'daily' }, timeSlot: 'evening', startDate: U.keyAdd(t, -30), sortKey: 'b', archivedAt: null },
      { id: 'r_gym', title: '力量训练', icon: '🏋️', schedule: { type: 'weekly', days: [1, 3, 5] }, timeSlot: 'evening', startDate: U.keyAdd(t, -30), sortKey: 'c', archivedAt: null },
      { id: 'r_deep', title: '深度工作 2 小时', icon: '🧠', schedule: { type: 'timesPerWeek', times: 5 }, timeSlot: 'morning', startDate: U.keyAdd(t, -30), sortKey: 'd', archivedAt: null },
      { id: 'r_meditate', title: '冥想 10 分钟', icon: '🧘', schedule: { type: 'daily' }, timeSlot: 'anytime', startDate: U.keyAdd(t, -30), sortKey: 'e', archivedAt: null }
    ];

    var checkins = [];
    function ck(rid, key, status) {
      checkins.push({ id: U.uid('c'), routineId: rid, date: key, status: status || 'done', createdAt: nowISO() });
    }
    for (var i = 0; i < 7; i++) ck('r_read', U.keyAdd(t, -i));
    ck('r_listen', U.keyAdd(t, -1)); ck('r_listen', U.keyAdd(t, -2)); ck('r_listen', U.keyAdd(t, -3));
    if (U.keyAdd(ws, 0) <= t) ck('r_gym', U.keyAdd(ws, 0));
    if (U.keyAdd(ws, 0) <= t) ck('r_deep', U.keyAdd(ws, 0));
    if (U.keyAdd(ws, 1) <= t) ck('r_deep', U.keyAdd(ws, 1));
    if (U.keyAdd(t, -1) > ws) ck('r_meditate', U.keyAdd(t, -1), 'skipped');

    var longTasks = [
      { id: 'lt_thesis', title: '写完毕业论文', description: '从选题到答辩的完整链路。', motivation: '顺利毕业，也想证明自己能啃硬骨头。', startDate: U.keyAdd(t, -40), targetDate: U.keyAdd(t, 150), status: 'active', progressMode: 'auto', manualProgress: 0, color: '#2f6b5a' },
      { id: 'lt_portfolio', title: '打造个人作品集', description: '把散落的项目整理成可展示的案例。', motivation: '换个更自由的工作方式。', startDate: U.keyAdd(t, -10), targetDate: U.keyAdd(t, 90), status: 'active', progressMode: 'auto', manualProgress: 0, color: '#3b6ea5' },
      { id: 'lt_half', title: '跑一次半马', description: '目标：无伤完赛。', motivation: '想在 40 岁前完成一次。', startDate: U.keyAdd(t, -5), targetDate: U.keyAdd(t, 120), status: 'active', progressMode: 'auto', manualProgress: 0, color: '#a86a16' },
      { id: 'lt_ts', title: '系统学习 TypeScript', description: '补齐类型系统与工程化。', motivation: '写出更可靠的前端代码。', startDate: U.keyAdd(t, -60), targetDate: U.keyAdd(t, 30), status: 'paused', progressMode: 'manual', manualProgress: 40, color: '#7a5aa6' },
      { id: 'lt_books', title: '读完 12 本书', description: '每月一本，非虚构为主。', motivation: '保持输入。', startDate: U.keyAdd(t, -300), targetDate: U.keyAdd(t, -10), status: 'done', progressMode: 'auto', manualProgress: 100, color: '#5c636b' }
    ];

    var subTasks = [
      mkSub({ longTaskId: 'lt_thesis', title: '确定选题', status: 'done', dueDate: U.keyAdd(t, -20), weight: 1, completedAt: U.keyAdd(t, -18) + 'T20:00:00' }),
      mkSub({ longTaskId: 'lt_thesis', title: '文献综述', status: 'done', dueDate: U.keyAdd(t, -6), weight: 2, completedAt: U.keyAdd(t, -4) + 'T22:00:00' }),
      mkSub({ longTaskId: 'lt_thesis', title: '开题报告', dueDate: U.keyAdd(t, 10), weight: 2 }),
      mkSub({ longTaskId: 'lt_thesis', title: '完成初稿', dueDate: U.keyAdd(t, 60), weight: 3 }),
      mkSub({ longTaskId: 'lt_thesis', title: '预答辩与定稿', dueDate: U.keyAdd(t, 140), weight: 1 }),
      mkSub({ longTaskId: 'lt_portfolio', title: '梳理项目清单', status: 'done', dueDate: U.keyAdd(t, -2), weight: 1, completedAt: U.keyAdd(t, -3) + 'T21:00:00' }),
      mkSub({ longTaskId: 'lt_portfolio', title: '重做首页', dueDate: U.keyAdd(t, 20), weight: 2 }),
      mkSub({ longTaskId: 'lt_portfolio', title: '写 3 篇 case study', dueDate: U.keyAdd(t, 60), weight: 3 }),
      mkSub({ longTaskId: 'lt_half', title: '制定 12 周训练计划', dueDate: U.keyAdd(t, 3), weight: 1 }),
      mkSub({ longTaskId: 'lt_half', title: '每周 3 次跑步', dueDate: U.keyAdd(t, 60), weight: 2 }),
      mkSub({ longTaskId: 'lt_half', title: '跑一次 10km', dueDate: U.keyAdd(t, 45), weight: 1 }),
      mkSub({ longTaskId: 'lt_half', title: '半马比赛', dueDate: U.keyAdd(t, 120), weight: 2 }),
      mkSub({ longTaskId: 'lt_books', title: '《深度工作》', status: 'done', weight: 1, completedAt: U.keyAdd(t, -100) + 'T20:00:00' }),
      mkSub({ longTaskId: 'lt_books', title: '《卡片笔记写作法》', status: 'done', weight: 1, completedAt: U.keyAdd(t, -60) + 'T20:00:00' }),
      mkSub({ longTaskId: 'lt_books', title: '《周计划》', status: 'done', weight: 1, completedAt: U.keyAdd(t, -20) + 'T20:00:00' })
    ];

    var weeks = {};
    weeks[prev2Key] = {
      weekKey: prev2Key, planText: '完成需求梳理\n搭好本地数据层', planSourceWeek: null,
      planFrozenAt: prev2Ws + 'T00:00:00', planState: 'frozen', reviewStatus: 'done',
      review: { q1: '把需求收敛成 12 条规则。', q2: '数据层低估了迁移成本。', q3: '先写状态机再写页面，返工少。', q4: '每天先做最重要的那件事。', blockers: ['时间'], rating: 4, reviewedAt: prev2Ws + 'T21:00:00' },
      nextPlanText: '完成 PRD 初稿并评审\n恢复每周三次运动', sealed: true
    };
    weeks[prevKey] = {
      weekKey: prevKey, planText: weeks[prev2Key].nextPlanText, planSourceWeek: prev2Key,
      planFrozenAt: prevWs + 'T00:00:00', planState: 'frozen', reviewStatus: 'done',
      review: { q1: 'PRD 初稿完成，评审通过。', q2: '原型启动比预期晚两天。', q3: '把「下周计划」写成可验收的结果，比写愿望有用。', q4: '每天先推进原型，再处理杂事。', blockers: ['时间', '计划过大'], rating: 4, reviewedAt: U.keyAdd(prevWs, 6) + 'T21:30:00' },
      nextPlanText: '完成 PRD 评审并定稿\n原型覆盖今天 / 本周 / 长期三页\n恢复每周三次运动', sealed: true
    };
    weeks[curKey] = {
      weekKey: curKey, planText: weeks[prevKey].nextPlanText, planSourceWeek: prevKey,
      planFrozenAt: ws + 'T00:00:00', planState: 'frozen', reviewStatus: 'draft',
      review: { q1: 'PRD 定稿，今天页雏形出来了。', q2: '节律打卡断了两天，晚上时间被会议挤占。', q3: '', q4: '', blockers: ['时间'], rating: 4, reviewedAt: null },
      nextPlanText: '', sealed: false
    };

    var dayLogs = {};
    dayLogs[t] = { focusText: '把今天页的交互骨架跑通，再谈视觉。', note: '' };
    dayLogs[U.keyAdd(t, -1)] = { focusText: '把 PRD 的验收标准补齐。', note: '' };

    var focusSessions = [
      { id: 'fs_seed1', date: t, taskId: tasks[1].id, routineId: null, startedAt: t + 'T09:00:00', endedAt: t + 'T09:25:00', plannedMin: 25, actualMin: 25, status: 'completed', createdAt: nowISO() },
      { id: 'fs_seed2', date: t, taskId: null, routineId: null, startedAt: t + 'T10:00:00', endedAt: t + 'T10:20:00', plannedMin: 25, actualMin: 20, status: 'completed', createdAt: nowISO() }
    ];

    return {
      schemaVersion: 2,
      createdAt: nowISO(),
      clockOffsetDays: 0,
      settings: { theme: 'auto', font: 'md', motion: true, userName: 'George', prompts: [], focusDefaultMin: 25 },
      tasks: tasks, routines: routines, checkins: checkins,
      longTasks: longTasks, subTasks: subTasks, dayLogs: dayLogs, focusSessions: focusSessions, weeks: weeks
    };
  }

  /* ---------------- persistence ---------------- */
  function save() {
    if (hasLS) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S.data)); }
      catch (e) { WL.lastSaveError = e; }
    }
  }
  function normalize(d) {
    d = d || {};
    ['tasks', 'routines', 'checkins', 'longTasks', 'subTasks', 'focusSessions'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; });
    d.weeks = d.weeks || {};
    d.dayLogs = d.dayLogs || {};
    Object.keys(d.dayLogs).forEach(function (k) { delete d.dayLogs[k].focusDone; });
    d.settings = Object.assign({ theme: 'auto', font: 'md', motion: true, userName: 'George', prompts: [], focusDefaultMin: 25 }, d.settings || {});
    d.clockOffsetDays = Number(d.clockOffsetDays) || 0;
    var cw = U.isoWeekKey(U.keyAdd(U.realTodayKey(), d.clockOffsetDays));
    if (d.weeks[cw]) d.weeks[cw].sealed = false;
    d.tasks.forEach(function (t) {
      if (!t.subTaskId) return;
      var sub = d.subTasks.find(function (x) { return x.id === t.subTaskId; });
      if (sub && sub.linkCreated === undefined) {
        sub.linkCreated = sub.title === t.title && sub.dueDate === t.plannedDate;
      }
    });
    d.schemaVersion = 2;
    return d;
  }
  function load() {
    var raw = null;
    if (hasLS) { try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; } }
    if (raw) {
      try { S.data = normalize(JSON.parse(raw)); return S.data; } catch (e) { /* fall through to seed */ }
    }
    S.data = seed();
    save();
    return S.data;
  }
  function reset() { S.data = seed(); save(); }

  /* ---------------- queries ---------------- */
  function D() { return S.data; }
  function tasks() { return D().tasks.filter(function (t) { return !t.deletedAt; }); }
  function taskById(id) { return D().tasks.find(function (t) { return t.id === id; }); }
  function subsOf(ltId) { return D().subTasks.filter(function (s) { return s.longTaskId === ltId && !s.deletedAt; }); }
  function longById(id) { return D().longTasks.find(function (x) { return x.id === id; }); }
  function routines() { return D().routines.filter(function (r) { return !r.archivedAt; }); }
  function dayLog(key) { return D().dayLogs[key] || null; }
  function week(wk) { return D().weeks[wk] || null; }
  function checkinOf(routineId, dateKey) {
    return D().checkins.find(function (c) { return c.routineId === routineId && c.date === dateKey; });
  }

  function sortTasks(list) {
    return list.slice().sort(function (a, b) {
      var pa = a.priority || 0, pb = b.priority || 0;
      var ra = pa === 0 ? 9 : pa, rb = pb === 0 ? 9 : pb;
      if (ra !== rb) return ra - rb;
      return String(a.createdAt).localeCompare(String(b.createdAt));
    });
  }
  function tasksOn(dateKey) {
    return sortTasks(tasks().filter(function (t) { return t.plannedDate === dateKey && t.status !== 'cancelled'; }));
  }
  function tasksInWeek(wk) {
    var days = U.weekDays(wk), start = days[0], end = days[6];
    return tasks().filter(function (t) {
      return t.plannedDate && t.plannedDate >= start && t.plannedDate <= end && t.status !== 'cancelled';
    });
  }
  function overdueTasks() {
    var t = today();
    return sortTasks(tasks().filter(function (x) {
      return x.plannedDate && x.plannedDate < t && (x.status === 'todo' || x.status === 'doing');
    }));
  }
  function inboxTasks() {
    return sortTasks(tasks().filter(function (x) { return !x.plannedDate && x.status !== 'done'; }));
  }
  function doneToday() {
    return tasks().filter(function (x) { return x.plannedDate === today() && x.status === 'done'; })
      .sort(function (a, b) { return String(b.completedAt || '').localeCompare(String(a.completedAt || '')); });
  }

  function longProgress(lt) {
    if (!lt) return 0;
    if (lt.progressMode === 'manual') return U.clamp(Number(lt.manualProgress) || 0, 0, 100);
    var subs = subsOf(lt.id);
    var total = subs.reduce(function (s, x) { return s + (Number(x.weight) || 1); }, 0);
    if (!total) return 0;
    var done = subs.reduce(function (s, x) { return s + (x.status === 'done' ? (Number(x.weight) || 1) : 0); }, 0);
    return Math.round((done / total) * 100);
  }
  function subProgress(ltId) {
    var subs = subsOf(ltId);
    return { done: subs.filter(function (s) { return s.status === 'done'; }).length, total: subs.length };
  }

  /* ---------------- weekly metrics (single source) ---------------- */
  function routineEligibleDays(r, wk) {
    var days = U.weekDays(wk);
    return days.filter(function (d, i) {
      if (r.startDate && d < r.startDate) return false;
      if (r.endDate && d > r.endDate) return false;
      if (r.schedule.type === 'daily') return true;
      if (r.schedule.type === 'weekly') return r.schedule.days.indexOf(i + 1) >= 0;
      return false;
    });
  }
  function routineTargetInWeek(r, wk) {
    if (r.schedule.type === 'timesPerWeek') return Number(r.schedule.times) || 3;
    return routineEligibleDays(r, wk).length;
  }
  // 进行中的一周：达成率只按「截至今天应做」的天数计算，避免周一就显示 1/7。
  function routineExpectedInWeek(r, wk) {
    if (wk !== currentWeek()) return routineTargetInWeek(r, wk);
    if (r.schedule.type === 'timesPerWeek') {
      var elapsed = U.clamp(U.daysBetween(U.weekDays(wk)[0], today()) + 1, 0, 7);
      return Math.min(Number(r.schedule.times) || 3, elapsed);
    }
    return routineEligibleDays(r, wk).filter(function (d) { return d <= today(); }).length;
  }
  function routineWeekStat(r, wk) {
    var days = U.weekDays(wk), start = days[0], end = days[6];
    var cs = D().checkins.filter(function (c) { return c.routineId === r.id && c.date >= start && c.date <= end; });
    var done = cs.filter(function (c) { return c.status === 'done'; }).length;
    var skipped = cs.filter(function (c) { return c.status === 'skipped'; }).length;
    var target = routineTargetInWeek(r, wk);
    var expected = routineExpectedInWeek(r, wk);
    var denom = Math.max(expected - Math.min(skipped, expected), 0);
    var rate = denom > 0 ? Math.round((Math.min(done, denom) / denom) * 100) : null;
    return { done: done, skipped: skipped, target: target, expected: expected, rate: rate };
  }
  function routineStreak(r) {
    var k = today(), n = 0;
    if (!checkinOf(r.id, k) || checkinOf(r.id, k).status !== 'done') k = U.keyAdd(k, -1);
    var guard = 0;
    while (guard++ < 400) {
      var c = checkinOf(r.id, k);
      if (!c || c.status !== 'done') break;
      n++; k = U.keyAdd(k, -1);
    }
    return n;
  }
  function routineVisibleOn(r, dateKey) {
    if (r.startDate && dateKey < r.startDate) return false;
    if (r.endDate && dateKey > r.endDate) return false;
    if (r.schedule.type === 'weekly') {
      var d = U.dow(dateKey) || 7;
      return r.schedule.days.indexOf(d) >= 0;
    }
    return true;
  }
  function routinesOn(dateKey, opts) {
    opts = opts || {};
    var wk = U.isoWeekKey(dateKey);
    return routines().filter(function (r) { return routineVisibleOn(r, dateKey); }).filter(function (r) {
      if (r.schedule.type !== 'timesPerWeek') return true;
      if (opts.includeAchieved) return true;
      var st = routineWeekStat(r, wk);
      return st.done < (Number(r.schedule.times) || 3);
    });
  }
  function routinesToday() { return routinesOn(today()); }
  function routinesAchieved() {
    return routines().filter(function (r) { return routineVisibleOn(r, today()); }).filter(function (r) {
      if (r.schedule.type !== 'timesPerWeek') return false;
      var st = routineWeekStat(r, currentWeek());
      return st.done >= (Number(r.schedule.times) || 3);
    });
  }

  function sessionsOn(dateKey) {
    return D().focusSessions.filter(function (f) { return f.date === dateKey && f.status === 'completed'; });
  }
  function focusDayStats(dateKey) {
    var list = sessionsOn(dateKey);
    return {
      count: list.length,
      minutes: list.reduce(function (a, f) { return a + (Number(f.actualMin) || 0); }, 0),
      sessions: list
    };
  }
  function focusWeekStats(wk) {
    var days = U.weekDays(wk);
    var list = D().focusSessions.filter(function (f) {
      return f.status === 'completed' && f.date >= days[0] && f.date <= days[6];
    });
    return {
      count: list.length,
      minutes: list.reduce(function (a, f) { return a + (Number(f.actualMin) || 0); }, 0),
      sessions: list
    };
  }

  function weekMetrics(wk) {
    var days = U.weekDays(wk), start = days[0], end = days[6];
    var cur = currentWeek();
    var list = tasksInWeek(wk);
    var done = list.filter(function (t) { return t.status === 'done'; });
    var isPast = wk < cur;
    var overdue = list.filter(function (t) {
      if (t.status === 'done') return false;
      return isPast ? true : t.plannedDate < today();
    });
    var fs = focusWeekStats(wk);
    var rTotal = 0, rExpected = 0, rDone = 0, rSkip = 0;
    routines().forEach(function (r) {
      var st = routineWeekStat(r, wk);
      rTotal += st.target; rExpected += st.expected;
      rDone += Math.min(st.done, st.expected); rSkip += st.skipped;
    });
    var rDenom = Math.max(rExpected - rSkip, 0);
    var routineRate = rDenom > 0 ? Math.round((rDone / rDenom) * 100) : null;

    var perDay = days.map(function (d) {
      var dayTasks = list.filter(function (t) { return t.plannedDate === d; });
      return {
        key: d,
        count: dayTasks.filter(function (t) { return t.status === 'done'; }).length,
        planned: dayTasks.length
      };
    });

    // 本周还没复盘时，不把「连续复盘」清零——先数到上一周。
    var streak = 0, k = wk;
    if (k === cur && !(D().weeks[k] && D().weeks[k].reviewStatus === 'done')) k = U.weekKeyAdd(k, -1);
    while (D().weeks[k] && D().weeks[k].reviewStatus === 'done') { streak++; k = U.weekKeyAdd(k, -1); }

    var advanced = {};
    D().subTasks.forEach(function (s) {
      if (s.status !== 'done' || !s.completedAt || s.deletedAt) return;
      var ck = String(s.completedAt).slice(0, 10);
      if (ck >= start && ck <= end) advanced[s.longTaskId] = true;
    });

    return {
      weekKey: wk, start: start, end: end,
      total: list.length, done: done.length,
      rate: list.length ? Math.round((done.length / list.length) * 100) : null,
      overdue: overdue.length,
      routineRate: routineRate, routineDone: rDone, routineTarget: rTotal, routineExpected: rExpected, routineSkipped: rSkip,
      focusMinutes: fs.minutes, focusCount: fs.count,
      reviewStreak: streak, perDay: perDay,
      advanced: Object.keys(advanced).length,
      isCurrent: wk === cur, isPast: isPast, isFuture: wk > cur
    };
  }

  /* ---------------- mutations ---------------- */
  function ensureWeek(wk) {
    if (D().weeks[wk]) return D().weeks[wk];
    var prevKey = U.weekKeyAdd(wk, -1);
    var prev = D().weeks[prevKey];
    var rec = {
      weekKey: wk,
      planText: prev && prev.nextPlanText ? String(prev.nextPlanText).trim() : '',
      planSourceWeek: prev ? prevKey : null,
      planFrozenAt: U.weekStartOfKey(wk) + 'T00:00:00',
      planState: 'frozen',
      reviewStatus: 'none',
      review: { q1: '', q2: '', q3: '', q4: '', blockers: [], rating: 0, reviewedAt: null },
      nextPlanText: '',
      sealed: false
    };
    D().weeks[wk] = rec;
    if (prev && !prev.sealed) prev.sealed = true;
    save();
    return rec;
  }

  function addTask(fields) {
    var t = Object.assign({
      id: U.uid('t'), title: '', note: '', status: 'todo', plannedDate: today(), priority: 0,
      tags: [], estimateMin: 0, longTaskId: null, subTaskId: null, sortKey: String(Date.now()),
      createdAt: nowISO(), completedAt: null, deletedAt: null
    }, fields || {});
    t.title = String(t.title || '').trim();
    if (!t.title) return null;
    D().tasks.push(t);
    save();
    return t;
  }
  function updateTask(id, patch) {
    var t = taskById(id);
    if (!t) return null;
    Object.assign(t, patch);
    if (patch && t.subTaskId) {
      var s = D().subTasks.find(function (x) { return x.id === t.subTaskId; });
      if (s) {
        if (Object.prototype.hasOwnProperty.call(patch, 'plannedDate')) s.dueDate = t.plannedDate || null;
        if (Object.prototype.hasOwnProperty.call(patch, 'note')) s.note = t.note || '';
      }
    }
    save();
    return t;
  }
  function deleteTask(id) {
    var t = taskById(id);
    if (!t) return null;
    if (t.subTaskId) {
      var s = D().subTasks.find(function (x) { return x.id === t.subTaskId && !x.deletedAt; });
      if (s && s.linkCreated) s.deletedAt = nowISO();
    }
    t.deletedAt = nowISO();
    save();
    return t;
  }
  function unlinkTask(id) {
    var t = taskById(id);
    if (!t) return null;
    var removed = null;
    if (t.subTaskId) {
      var s = D().subTasks.find(function (x) { return x.id === t.subTaskId && !x.deletedAt; });
      if (s && s.linkCreated) { s.deletedAt = nowISO(); removed = s; }
    }
    t.longTaskId = null; t.subTaskId = null;
    save();
    return { task: t, removedSubtask: removed };
  }
  function linkedTaskForSub(subId) {
    return tasks().find(function (t) { return t.subTaskId === subId && !t.deletedAt; }) || null;
  }
  function restoreTask(id) {
    var t = taskById(id);
    if (!t) return null;
    t.deletedAt = null;
    save();
    return t;
  }
  function toggleTask(id) {
    var t = taskById(id);
    if (!t) return null;
    if (t.status === 'done') {
      t.status = 'todo'; t.completedAt = null;
      if (t.subTaskId) {
        var s = D().subTasks.find(function (x) { return x.id === t.subTaskId; });
        if (s) { s.status = 'todo'; s.completedAt = null; }
      }
    } else {
      t.status = 'done'; t.completedAt = nowISO();
      if (t.subTaskId) {
        var s2 = D().subTasks.find(function (x) { return x.id === t.subTaskId; });
        if (s2) { s2.status = 'done'; s2.completedAt = nowISO(); }
      }
    }
    save();
    return t;
  }
  function toggleCheckin(routineId, dateKey) {
    var existing = checkinOf(routineId, dateKey);
    if (existing) {
      D().checkins = D().checkins.filter(function (c) { return c !== existing; });
      save();
      return { removed: existing };
    }
    var c = { id: U.uid('c'), routineId: routineId, date: dateKey, status: 'done', createdAt: nowISO() };
    D().checkins.push(c);
    save();
    return { added: c };
  }
  function skipRoutine(routineId, dateKey) {
    var existing = checkinOf(routineId, dateKey);
    if (existing && existing.status === 'skipped') {
      D().checkins = D().checkins.filter(function (c) { return c !== existing; });
      save();
      return { removed: existing };
    }
    if (existing) existing.status = 'skipped';
    else D().checkins.push({ id: U.uid('c'), routineId: routineId, date: dateKey, status: 'skipped', createdAt: nowISO() });
    save();
    return {};
  }
  function restoreCheckin(c) {
    if (!c) return;
    D().checkins.push(c.setting || c);
    save();
  }
  function setFocus(dateKey, text) {
    var lg = D().dayLogs[dateKey] || { focusText: '', note: '' };
    lg.focusText = String(text || '');
    if (!lg.focusText) delete D().dayLogs[dateKey];
    else D().dayLogs[dateKey] = lg;
    save();
  }

  function recordFocus(o) {
    o = o || {};
    var minutes = Math.max(1, Math.round(Number(o.actualMin) || 0));
    var date = o.date || today();
    var f = {
      id: U.uid('fs'), date: date, taskId: o.taskId || null, routineId: o.routineId || null,
      startedAt: o.startedAt || nowISO(), endedAt: o.endedAt || nowISO(),
      plannedMin: Number(o.plannedMin) || 25, actualMin: minutes,
      status: 'completed', createdAt: nowISO()
    };
    D().focusSessions.push(f);
    save();
    return f;
  }

  function validateRoutine(f) {
    if (!String(f.title || '').trim()) return '先给它起个名字';
    if (f.schedule.type === 'weekly' && (!f.schedule.days || !f.schedule.days.length)) return '每周节律至少要选一天';
    if (f.schedule.type === 'timesPerWeek' && !(Number(f.schedule.times) >= 1 && Number(f.schedule.times) <= 7)) return '每周次数需在 1–7 之间';
    if (f.startDate && f.endDate && f.endDate < f.startDate) return '开始日期不能晚于结束日期';
    return '';
  }
  function addRoutine(fields) {
    var r = Object.assign({
      id: U.uid('r'), title: '', icon: '✅', schedule: { type: 'daily' }, timeSlot: 'anytime',
      startDate: today(), endDate: null, sortKey: 'r' + Date.now(), archivedAt: null
    }, fields || {});
    r.title = String(r.title || '').trim();
    var err = validateRoutine(r);
    if (err) return { ok: false, reason: err };
    D().routines.push(r);
    save();
    return { ok: true, routine: r };
  }
  function updateRoutine(id, patch) {
    var r = D().routines.find(function (x) { return x.id === id; });
    if (!r) return { ok: false, reason: '没有找到这条节律' };
    var next = Object.assign({}, r, patch, {});
    next.title = String(next.title || '').trim();
    var err = validateRoutine(next);
    if (err) return { ok: false, reason: err };
    Object.assign(r, next);
    save();
    return { ok: true, routine: r };
  }
  function archiveRoutine(id) {
    var r = D().routines.find(function (x) { return x.id === id; });
    if (!r) return null;
    r.archivedAt = nowISO();
    save();
    return r;
  }
  function restoreRoutine(id) {
    var r = D().routines.find(function (x) { return x.id === id; });
    if (!r) return null;
    r.archivedAt = null;
    save();
    return r;
  }

  function addLongTask(fields) {
    var lt = Object.assign({
      id: U.uid('lt'), title: '', description: '', motivation: '', startDate: today(),
      targetDate: null, status: 'active', progressMode: 'auto', manualProgress: 0,
      color: '#2f6b5a', createdAt: nowISO()
    }, fields || {});
    lt.title = String(lt.title || '').trim();
    if (!lt.title) return null;
    D().longTasks.push(lt);
    save();
    return lt;
  }
  function updateLongTask(id, patch) { var lt = longById(id); if (!lt) return null; Object.assign(lt, patch); save(); return lt; }
  function deleteLongTask(id) {
    var lt = longById(id);
    if (!lt) return null;
    lt.deletedAt = nowISO();
    subsOf(id).forEach(function (s) { s.deletedAt = nowISO(); });
    D().tasks.forEach(function (t) { if (t.longTaskId === id) { t.longTaskId = null; t.subTaskId = null; } });
    save();
    return lt;
  }
  function addSubTask(ltId, title, opts) {
    title = String(title || '').trim();
    if (!title) return null;
    var subs = subsOf(ltId);
    var s = Object.assign({
      id: U.uid('s'), longTaskId: ltId, title: title, status: 'todo', dueDate: null,
      weight: 1, sortKey: String(Date.now()), completedAt: null, deletedAt: null,
      note: '', linkCreated: false
    }, opts || {});
    D().subTasks.push(s);
    if (longById(ltId)) longById(ltId).status = longById(ltId).status === 'done' ? 'active' : longById(ltId).status;
    save();
    return s;
  }
  function toggleSubTask(id) {
    var s = D().subTasks.find(function (x) { return x.id === id; });
    if (!s) return null;
    s.status = s.status === 'done' ? 'todo' : 'done';
    s.completedAt = s.status === 'done' ? nowISO() : null;
    D().tasks.forEach(function (t) {
      if (t.subTaskId === id && !t.deletedAt) {
        t.status = s.status;
        t.completedAt = s.completedAt;
      }
    });
    save();
    return s;
  }
  function updateSubTask(id, patch) {
    var s = D().subTasks.find(function (x) { return x.id === id; });
    if (!s) return null;
    Object.assign(s, patch || {});
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'dueDate')) {
      s.dueDate = patch.dueDate || null;
      D().tasks.forEach(function (t) {
        if (t.subTaskId === id && !t.deletedAt) t.plannedDate = s.dueDate;
      });
    }
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'note')) {
      D().tasks.forEach(function (t) {
        if (t.subTaskId === id && !t.deletedAt) t.note = patch.note || '';
      });
    }
    save();
    return s;
  }
  function deleteSubTask(id) {
    var s = D().subTasks.find(function (x) { return x.id === id; });
    if (!s) return null;
    s.deletedAt = nowISO();
    D().tasks.forEach(function (t) {
      if (t.subTaskId === id && !t.deletedAt) { t.longTaskId = null; t.subTaskId = null; }
    });
    save(); return s;
  }
  function subtaskLinkedToday(subId) {
    return linkedTaskForSub(subId);
  }
  function addSubtaskToToday(ltId, subId) {
    if (subtaskLinkedToday(subId)) return { duplicate: true };
    var s = D().subTasks.find(function (x) { return x.id === subId; });
    if (!s) return null;
    var t = addTask({
      title: s.title, plannedDate: today(), priority: 1, tags: [],
      longTaskId: ltId, subTaskId: subId, note: '来自长期任务'
    });
    return { task: t };
  }

  function saveReview(wk, patch) {
    var rec = D().weeks[wk];
    if (!rec) return null;
    rec.review = Object.assign({ q1: '', q2: '', q3: '', q4: '', blockers: [], rating: 0, reviewedAt: null }, rec.review || {}, patch);
    if (rec.reviewStatus !== 'done' && rec.reviewStatus !== 'none') rec.reviewStatus = 'draft';
    if (rec.reviewStatus === 'none') rec.reviewStatus = 'draft';
    save();
    return rec;
  }
  function completeReview(wk) {
    var rec = D().weeks[wk];
    if (!rec) return { ok: false, reason: 'missing' };
    var r = rec.review || {};
    if (!String(r.q1 || '').trim()) return { ok: false, reason: 'q1' };
    if (!String(r.q4 || '').trim()) return { ok: false, reason: 'q4' };
    rec.reviewStatus = 'done';
    rec.review.reviewedAt = nowISO();
    save();
    return { ok: true };
  }
  function reopenReview(wk) {
    var rec = D().weeks[wk];
    if (!rec) return null;
    rec.reviewStatus = 'draft';
    save();
    return rec;
  }
  function saveNextPlan(wk, text) {
    var rec = D().weeks[wk];
    if (!rec) return null;
    if (rec.sealed && wk < currentWeek()) return null;
    if (rec.sealed) rec.sealed = false;
    rec.nextPlanText = String(text || '');
    save();
    return rec;
  }
  function setWeekPlan(wk, text) {
    var rec = D().weeks[wk];
    if (!rec || rec.planState === 'frozen') return { ok: false, reason: 'frozen' };
    rec.planText = text;
    save();
    return { ok: true };
  }

  function advanceWeek(delta) {
    D().clockOffsetDays = (Number(D().clockOffsetDays) || 0) + delta * 7;
    if (delta > 0) ensureWeek(currentWeek());
    var cur = D().weeks[currentWeek()];
    if (cur) cur.sealed = false;
    save();
    return currentWeek();
  }
  function resetClock() {
    D().clockOffsetDays = 0;
    var cur = D().weeks[currentWeek()];
    if (cur) cur.sealed = false;
    save();
  }

  function exportJSON() {
    var payload = {
      schemaVersion: 2,
      exportedAt: nowISO(),
      deviceId: 'prototype',
      data: {
        tasks: D().tasks, routines: D().routines, checkins: D().checkins,
        longTasks: D().longTasks, subTasks: D().subTasks, dayLogs: D().dayLogs,
        focusSessions: D().focusSessions, weeks: D().weeks, settings: D().settings
      }
    };
    return payload;
  }
  function importJSON(obj) {
    if (!obj || !obj.data || !Array.isArray(obj.data.tasks)) return { ok: false, reason: 'format' };
    var old = S.data;
    try {
      var d = normalize(JSON.parse(JSON.stringify(obj.data)));
      d.clockOffsetDays = old.clockOffsetDays;
      d.createdAt = old.createdAt;
      S.data = d;
      save();
      return { ok: true, counts: { tasks: d.tasks.length, weeks: Object.keys(d.weeks).length } };
    } catch (e) {
      S.data = old;
      return { ok: false, reason: 'parse' };
    }
  }

  WL.store = {
    S: S, load: load, save: save, reset: reset, seed: seed,
    today: today, currentWeek: currentWeek,
    tasks: tasks, taskById: taskById, tasksOn: tasksOn, tasksInWeek: tasksInWeek,
    overdueTasks: overdueTasks, inboxTasks: inboxTasks, doneToday: doneToday, sortTasks: sortTasks,
    routines: routines, subsOf: subsOf, longById: longById, dayLog: dayLog, week: week,
    routines: routines, checkinOf: checkinOf, routinesOn: routinesOn, routinesToday: routinesToday, routinesAchieved: routinesAchieved, routineVisibleOn: routineVisibleOn,
    focusDayStats: focusDayStats, focusWeekStats: focusWeekStats, sessionsOn: sessionsOn,
    longProgress: longProgress, subProgress: subProgress, routineWeekStat: routineWeekStat,
    routineStreak: routineStreak, routineTargetInWeek: routineTargetInWeek,
    weekMetrics: weekMetrics,
    ensureWeek: ensureWeek, addTask: addTask, updateTask: updateTask, deleteTask: deleteTask,
    restoreTask: restoreTask, toggleTask: toggleTask, toggleCheckin: toggleCheckin, skipRoutine: skipRoutine,
    restoreCheckin: restoreCheckin, setFocus: setFocus, recordFocus: recordFocus,
    addRoutine: addRoutine, updateRoutine: updateRoutine, archiveRoutine: archiveRoutine, restoreRoutine: restoreRoutine,
    addLongTask: addLongTask, updateLongTask: updateLongTask, deleteLongTask: deleteLongTask,
    addSubTask: addSubTask, updateSubTask: updateSubTask, toggleSubTask: toggleSubTask, deleteSubTask: deleteSubTask,
    subtaskLinkedToday: subtaskLinkedToday, addSubtaskToToday: addSubtaskToToday,
    unlinkTask: unlinkTask, linkedTaskForSub: linkedTaskForSub,
    saveReview: saveReview, completeReview: completeReview, reopenReview: reopenReview,
    saveNextPlan: saveNextPlan, setWeekPlan: setWeekPlan,
    advanceWeek: advanceWeek, resetClock: resetClock,
    exportJSON: exportJSON, importJSON: importJSON
  };
})(typeof window !== 'undefined' ? window : globalThis);
