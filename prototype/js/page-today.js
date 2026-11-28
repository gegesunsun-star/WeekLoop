/* WeekLoop prototype — 今天 / 昨天 / 明天 page. */
(function () {
  'use strict';
  var WL = window.WL, V = WL.view, U = WL.util, st = WL.store, P = WL.parse;

  var PROMPTS = [
    '如果今天只能推进一件事，那会是什么？',
    '今天结束时，什么结果会让你觉得这一天没白过？',
    '把「应该做」换成「先做十分钟」，写下那件事。',
    '今天最想保护的一段时间，用来做什么？',
    '昨天哪件事值得今天延续？',
    '这周结束时，你希望已经完成了什么？',
    '先做最难的那一件，剩下的会变轻。',
    '如果今天状态只有 60 分，你依然能完成什么？'
  ];
  var PROMPTS_TOMORROW = [
    '明天最重要的一件事是什么？',
    '给明天留一段不被打扰的时间，用来做什么？',
    '明天最想避免的消耗是什么？',
    '如果明天只完成一件事，你希望是哪件？'
  ];

  var L = { promptShift: 0, doneOpen: false, inboxOpen: false, expanded: {} };

  function ctx() {
    var route = V.route();
    var date = V.viewDate(route);
    return { route: route, date: date, mode: V.viewMode(date), real: st.today(), wk: st.currentWeek() };
  }
  V.dayCtx = ctx;

  function promptOf(date, mode) {
    var d = V.d();
    var base = mode === 'tomorrow' ? PROMPTS_TOMORROW : PROMPTS;
    var list = (d.settings.prompts && d.settings.prompts.length && mode !== 'tomorrow') ? d.settings.prompts : base;
    return list[(U.dayOfYear(date) + L.promptShift) % list.length];
  }

  function hintFor(c) {
    if (c.mode === 'yesterday') {
      var n = st.tasksOn(c.date).filter(function (x) { return x.status !== 'done'; }).length;
      return n ? '<span class="hint-chip warn">' + V.icon('flag', 13) + '昨天还有 <b>' + n + '</b> 项没完成</span>'
        : '<span class="hint-chip calm">昨天已经收尾了。</span>';
    }
    if (c.mode === 'today') {
      var od = st.overdueTasks();
      if (od.length) {
        return '<button class="hint-chip warn" data-act="hint-jump">' + V.icon('flag', 13) +
          '有 <b>' + od.length + '</b> 项逾期，先处理它？</button>';
      }
    }
    var open = st.sortTasks(st.tasksOn(c.date).filter(function (x) { return x.status !== 'done'; }));
    if (open.length) {
      var f = open[0];
      return '<span class="hint-chip">' + V.icon('arrowRight', 13) + '下一步：<b>' + V.esc(f.title) + '</b>' +
        (f.estimateMin ? '<span class="muted"> · 约 ' + V.fmtMin(f.estimateMin) + '</span>' : '') + '</span>';
    }
    return '<span class="hint-chip">' + (c.mode === 'tomorrow' ? '明天还是空的，先放一件事进去。' : '先写下一件要做的事。') + '</span>';
  }

  function scheduleText(s) {
    if (!s) return '每天';
    if (s.type === 'weekly') return '周' + (s.days || []).map(function (d) { return '一二三四五六日'[d - 1]; }).join('/');
    if (s.type === 'timesPerWeek') return '每周 ' + s.times + ' 次';
    return '每天';
  }

  function routineRow(r, date, wk, opts) {
    opts = opts || {};
    var stat = st.routineWeekStat(r, wk);
    var c = st.checkinOf(r.id, date);
    var done = c && c.status === 'done';
    var skipped = c && c.status === 'skipped';
    var streak = st.routineStreak(r);
    var expanded = !!L.expanded[r.id];
    var targetText = r.schedule.type === 'timesPerWeek'
      ? stat.done + '/' + r.schedule.times
      : stat.done + '/' + stat.target;

    var dots = '';
    if (expanded && !opts.readonly) {
      var days = U.weekDays(wk);
      dots = '<div class="r-dots">' + days.map(function (d) {
        var cc = st.checkinOf(r.id, d);
        var cls = 'dot';
        if (cc && cc.status === 'done') cls += ' done';
        else if (cc && cc.status === 'skipped') cls += ' skipped';
        if (d === st.today()) cls += ' today';
        if (d > st.today()) cls += ' future';
        return '<button class="' + cls + '" data-act="routine-dot" data-id="' + V.esc(r.id) + '" data-date="' + d + '"' +
          (d > st.today() ? ' disabled' : '') + ' title="' + U.fmtMDCN(d) + ' ' + U.weekdayCN(d) + '">' + U.fmtMD(d).split('.')[1] + '</button>';
      }).join('') + '</div>' +
        '<div class="r-extra"><span class="muted">过去的日期可补记，未来不可勾选；跳过不计入达成率。</span>' +
        (!done && date === st.today() ? '<button class="link-btn" data-act="routine-skip" data-id="' + V.esc(r.id) + '">今天跳过</button>' : '') + '</div>';
    }

    return '<div class="routine' + (done ? ' is-done' : '') + (skipped ? ' is-skip' : '') + '">' +
      (opts.readonly
        ? '<span class="r-check is-locked">' + (done ? V.icon('check', 13) : '') + '</span>'
        : '<button class="r-check" data-act="routine-toggle" data-id="' + V.esc(r.id) + '" aria-label="打卡">' + V.icon('check', 13) + '</button>') +
      '<div class="r-main">' +
      (opts.readonly ? '<div class="r-head static">' : '<button class="r-head" data-act="routine-expand" data-id="' + V.esc(r.id) + '">') +
      '<span class="r-emoji">' + V.esc(r.icon || '•') + '</span>' +
      '<span class="r-title">' + V.esc(r.title) + '</span>' +
      '<span class="r-slot">' + V.slotLabel(r.timeSlot) + (r.schedule.type !== 'daily' ? ' · ' + scheduleText(r.schedule) : '') + '</span>' +
      (opts.readonly ? '</div>' : '</button>') +
      '<div class="r-meta"><span>本周 ' + targetText + '</span>' +
      (streak > 1 ? '<span class="streak">' + V.icon('flame', 12) + '连续 ' + streak + ' 天</span>' : '') +
      (skipped ? '<span class="skip-note">' + (date === st.today() ? '今天跳过' : '跳过') + '</span>' : '') + '</div>' +
      dots + '</div></div>';
  }

  function groupHead(key, label, count, cls) {
    var open = key === 'done' ? L.doneOpen : L.inboxOpen;
    return '<button class="group-head ' + (cls || '') + '" data-act="group-toggle" data-key="' + key + '">' +
      '<span class="gh-left">' + label + '<span class="count">' + count + '</span></span>' +
      '<span class="gh-chev' + (open ? ' open' : '') + '">' + V.icon('chevronDown', 16) + '</span></button>';
  }

  function focusStat(c) {
    var s = st.focusDayStats(c.date);
    if (c.mode === 'tomorrow') return '<span class="focus-stat muted">明天专注会记在当天</span>';
    if (!s.count) return '<span class="focus-stat muted">还没有专注记录</span>';
    return '<span class="focus-stat"><b>' + s.count + '</b> 个番茄 · ' + V.fmtMin(s.minutes) + '</span>';
  }

  V.pages.today = function () {
    var c = ctx();
    var d = V.d();
    var log = st.dayLog(c.date) || {};
    var dayIdx = U.dow(c.date) || 7;
    var daysLeft = 7 - dayIdx;
    var name = (d.settings && d.settings.userName) || '你';
    var isToday = c.mode === 'today';
    var readOnly = c.mode === 'yesterday';
    var canAdd = !readOnly;

    var dayTasks = st.sortTasks(st.tasksOn(c.date).filter(function (x) { return x.status !== 'done'; }));
    var doneList = st.tasksOn(c.date).filter(function (x) { return x.status === 'done'; });
    var overdue = isToday ? st.overdueTasks() : [];
    var inbox = canAdd ? st.inboxTasks() : [];
    var estTotal = dayTasks.reduce(function (s, x) { return s + (Number(x.estimateMin) || 0); }, 0);

    var routines = isToday ? st.routinesToday() : st.routines().filter(function (r) { return st.routineVisibleOn(r, c.date); });
    var doneRoutines = routines.filter(function (r) {
      var ci = st.checkinOf(r.id, c.date); return ci && ci.status === 'done';
    }).length;

    var title, sub;
    if (isToday) {
      title = U.greeting(new Date()) + '，' + V.esc(name) + '<span class="accent-dot">.</span>';
      sub = daysLeft > 0 ? '本周第 ' + dayIdx + ' 天 · 还剩 ' + daysLeft + ' 天' : '本周最后一天 · 给这一周收个尾';
    } else if (readOnly) {
      title = '回看 ' + U.fmtMDCN(c.date) + '，' + V.esc(name) + '<span class="accent-dot">.</span>';
      sub = '昨天只读 · 完成情况已经计入本周';
    } else {
      title = '提前安排 ' + U.fmtMDCN(c.date) + '，' + V.esc(name) + '<span class="accent-dot">.</span>';
      sub = '明天 · 可以加任务和写聚焦，打卡与完成留到当天';
    }

    var prev = U.keyAdd(c.date, -1), next = U.keyAdd(c.date, 1);
    var canPrev = U.daysBetween(c.real, prev) >= -1;
    var canNext = U.daysBetween(c.real, next) <= 1;
    var switchHTML = '<div class="date-switch">' +
      '<button class="ds-arrow" data-act="date-prev" title="前一天"' + (canPrev ? '' : ' disabled') + '>' + V.icon('chevronLeft', 16) + '</button>' +
      '<button class="ds-label" data-act="date-today" title="回到今天">' +
      '<span class="ds-mode">' + ({ yesterday: '昨天', today: '今天', tomorrow: '明天' })[c.mode] + '</span>' +
      '<span class="ds-date">' + U.fmtMDCN(c.date) + ' · ' + U.weekdayCN(c.date) + '</span></button>' +
      '<button class="ds-arrow" data-act="date-next" title="后一天"' + (canNext ? '' : ' disabled') + '>' + V.icon('chevronRight', 16) + '</button>' +
      '</div>';

    return '<header class="page-head' + (isToday ? '' : ' view-offset') + '">' +
      '<div><div class="eyebrow-row"><p class="eyebrow">第 ' + U.weekNumber(c.wk) + ' 周</p>' + switchHTML + '</div>' +
      '<h1>' + title + '</h1>' +
      '<p class="sub">' + sub + '</p></div>' +
      '<div class="head-actions"><button class="btn primary" data-act="focus-quick"' + (canAdd ? '' : ' disabled') + '>' + V.icon('plus', 15) + ' 记一件事 <kbd>N</kbd></button></div>' +
      '</header>' +

      '<section class="card focus-card' + (readOnly ? ' is-readonly' : '') + '">' +
      '<div class="focus-top"><div class="card-head"><h2>' + (c.mode === 'yesterday' ? '昨日聚焦' : c.mode === 'tomorrow' ? '明日聚焦' : '今日聚焦') + '</h2>' + hintFor(c) + '</div>' +
      '<div class="focus-mark">' + V.icon('target', 26) + '</div></div>' +
      '<textarea id="focus-text" class="focus-input" maxlength="140" rows="2"' + (readOnly ? ' readonly' : '') +
      ' placeholder="' + V.esc(readOnly ? '这一天没有留下聚焦。' : promptOf(c.date, c.mode)) + '">' + V.esc(log.focusText || '') + '</textarea>' +
      '<div class="focus-foot">' +
      '<div class="focus-tools">' + (!readOnly ? '<button class="link-btn" data-act="focus-shuffle">换个提示</button>' : '') +
      '<span id="focus-count" class="counter">' + String(log.focusText || '').length + ' / 140</span></div>' +
      '<div class="focus-side">' + focusStat(c) +
      (isToday ? '<button class="btn small" data-act="pomo-free">' + V.icon('play', 13) + ' 开始专注</button>' : '') +
      '</div></div></section>' +

      '<div class="today-grid">' +
      '<section class="card routines-card">' +
      '<div class="card-head"><h2>每日节律</h2>' +
      (isToday
        ? '<div class="head-tools"><span class="muted">今天 ' + doneRoutines + ' / ' + routines.length + '</span>' +
          '<button class="link-btn" data-act="routine-manager">管理</button></div>'
        : '<span class="muted">' + (readOnly ? '当天打卡' : '明天的安排') + '</span>') + '</div>' +
      '<p class="card-sub">' + (isToday ? '只显示今天该做的事；点开可补记本周。' : readOnly ? '昨天的节律按记录展示，不能再改。' : '节律从明天开始按计划出现，提前看看安排。') + '</p>' +
      '<div class="routines">' + (routines.length
        ? routines.map(function (r) { return routineRow(r, c.date, c.wk, { readonly: !isToday }); }).join('')
        : '<p class="empty-line">' + (isToday ? '今天没有安排的节律。' : '这一天没有节律安排。') + '</p>') +
      '</div></section>' +

      '<section class="card actions-card">' +
      '<div class="card-head"><h2>' + (readOnly ? '当天行动' : '行动清单') + '</h2><span class="muted">' + dayTasks.length + ' 项待办' +
      (estTotal ? ' · 约 ' + V.fmtMin(estTotal) : '') + '</span></div>' +
      (canAdd ? '<div class="quickadd"><span class="qa-plus">' + V.icon('plus', 16) + '</span>' +
        '<textarea id="qa-input" rows="1" placeholder="' + (c.mode === 'tomorrow' ? '给明天记一件事，回车保存' : '记一件事，回车保存') + '" autocomplete="off"></textarea>' +
        '<kbd class="qa-kbd">Enter</kbd></div>' +
        '<div class="qa-help">支持 明天 / 下周一 · #标签 · !1 优先级 · ~30m 预估 · @长期任务 · /inbox' +
        (c.mode === 'tomorrow' ? ' · 未写日期默认明天' : '') + '</div>' +
        '<div id="qa-preview" class="qa-preview" aria-live="polite"></div>'
        : '<p class="card-sub">过去的任务不能修改，可以在今天补一条跟进。</p>') +

      (overdue.length ? '<div class="group" id="group-overdue">' +
        '<div class="group-head static bad"><span class="gh-left">逾期<span class="count">' + overdue.length + '</span></span><span class="gh-note">不会自动滚到明天</span></div>' +
        '<div class="task-list">' + overdue.map(function (x) { return V.taskRow(x, { showDate: true }); }).join('') + '</div></div>' : '') +

      '<div class="group"><div class="group-head static"><span class="gh-left">' + (isToday ? '今天' : readOnly ? '未完成' : '计划') +
      '<span class="count">' + dayTasks.length + '</span></span></div>' +
      '<div class="task-list">' + (dayTasks.length
        ? dayTasks.map(function (x) {
          return V.taskRow(x, { viewDate: c.date, mode: c.mode, locked: !isToday, readonly: readOnly });
        }).join('')
        : '<div class="empty-box small">' + (readOnly ? '这一天没有未完成的任务。' : c.mode === 'tomorrow' ? '明天还没有安排。上面的输入框可以直接加。' : '今天还没有任务。上面的输入框等你一句话。') + '</div>') +
      '</div></div>' +

      '<div class="group">' + groupHead('done', isToday ? '已完成' : '当天完成', doneList.length) +
      (L.doneOpen ? '<div class="task-list">' + doneList.map(function (x) {
        return V.taskRow(x, { viewDate: c.date, readonly: true, past: c.mode !== 'today' });
      }).join('') + '</div>' : '') + '</div>' +

      (inbox.length ? '<div class="group">' + groupHead('inbox', '收集箱', inbox.length) +
        (L.inboxOpen ? '<div class="task-list">' + inbox.map(function (x) { return V.taskRow(x, { showDate: false }); }).join('') + '</div>' : '') + '</div>' : '') +
      '</section></div>';
  };

  /* ---------------- after render ---------------- */
  V.pages.today.after = function () {
    var c = ctx();
    var qa = document.getElementById('qa-input');
    if (qa) {
      qa.addEventListener('input', function () {
        qa.style.height = 'auto';
        qa.style.height = Math.min(qa.scrollHeight, 120) + 'px';
        updatePreview(qa.value, c);
      });
      qa.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          if (e.isComposing) return;
          e.preventDefault();
          submitQuickAdd(qa.value, !!e.metaKey || !!e.ctrlKey, c);
        } else if (e.key === 'Escape') {
          qa.value = ''; updatePreview('', c); qa.blur();
        }
      });
    }
    var ft = document.getElementById('focus-text');
    if (ft && !ft.readOnly) {
      var save = U.debounce(function () { st.setFocus(c.date, ft.value); }, 450);
      ft.addEventListener('input', function () {
        var cnt = document.getElementById('focus-count');
        if (cnt) cnt.textContent = ft.value.length + ' / 140';
        save();
      });
      ft.addEventListener('change', function () { st.setFocus(c.date, ft.value); });
    }
    var edit = document.querySelector('.t-edit-input');
    if (edit) {
      var committed = false;
      function commit() {
        if (committed) return; committed = true;
        var v = edit.value.trim();
        var id = edit.getAttribute('data-id');
        if (id && v) st.updateTask(id, { title: v });
        V.ui.editingTask = null;
        V.render();
      }
      edit.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        else if (e.key === 'Escape') { committed = true; V.ui.editingTask = null; V.render(); }
      });
      edit.addEventListener('blur', commit);
      edit.focus();
      edit.setSelectionRange(edit.value.length, edit.value.length);
    }
  };

  function chip(text, cls) { return '<span class="chip ' + (cls || '') + '">' + V.esc(text) + '</span>'; }

  function updatePreview(raw, c) {
    var box = document.getElementById('qa-preview');
    if (!box) return;
    if (!String(raw).trim()) { box.innerHTML = ''; return; }
    var r = P.parseInput(raw, { today: st.today(), longTasks: V.d().longTasks });
    var chips = [];
    if (r.inbox) chips.push(chip('收集箱', 'inbox'));
    if (r.date && r.date !== c.date) chips.push(chip('📅 ' + U.fmtMD(r.date) + ' ' + U.weekdayShort(r.date), 'date'));
    else if (!r.date) chips.push(chip(c.mode === 'tomorrow' ? '明天' : '今天', 'date soft'));
    if (r.priority) chips.push(chip('P' + r.priority, 'prio'));
    (r.tags || []).forEach(function (tag) { chips.push(chip('#' + tag, 'tag')); });
    if (r.estimateMin) chips.push(chip('~' + V.fmtMin(r.estimateMin), 'est'));
    if (r.longTaskTitle) chips.push(chip('🎯 ' + r.longTaskTitle, 'lt'));
    if (r.dateConflict) chips.push(chip('日期有冲突', 'warn'));
    var title = String(r.title || '').trim() || '（还没有标题）';
    box.innerHTML = '<span class="qa-parsed">将添加到 <b>' + (r.inbox ? '收集箱' : U.fmtMD(r.date || c.date)) + '</b>：' + V.esc(title) + '</span>' + chips.join('');
  }

  function submitQuickAdd(raw, close, c) {
    var lines = U.textTokens(raw);
    if (!lines.length) return;
    var created = [], conflict = false;
    lines.forEach(function (line) {
      var r = P.parseInput(line, { today: st.today(), longTasks: V.d().longTasks });
      if (!r.title) return;
      if (r.dateConflict) conflict = true;
      var task = st.addTask({
        title: r.title,
        plannedDate: r.inbox ? null : (r.date || c.date),
        priority: r.priority, tags: r.tags, estimateMin: r.estimateMin, longTaskId: r.longTaskId
      });
      if (task) created.push(task.id);
    });
    if (!created.length) { V.toast('没识别出任务内容'); return; }
    var qa = document.getElementById('qa-input');
    if (qa) { qa.value = ''; qa.style.height = 'auto'; }
    updatePreview('', c);
    V.render();
    if (close) { V.toast('已添加 ' + created.length + ' 项'); }
    else {
      V.ui.focusSel = '#qa-input';
      V.toast('已添加 ' + created.length + ' 项' + (conflict ? ' · 日期有冲突，按第一个' : ''), {
        action: '撤销', onAction: function () { created.forEach(function (id) { st.deleteTask(id); }); V.render(); }
      });
      var q = document.getElementById('qa-input');
      if (q) q.focus();
    }
  }
  V.actions['focus-quick'] = function () {
    if (ctx().mode === 'yesterday') { V.toast('昨天只读，切回今天再记录'); return; }
    V.ui.focusSel = '#qa-input'; V.render();
  };

  /* ---------------- date navigation ---------------- */
  V.actions['date-prev'] = function () {
    var c = ctx(); var prev = U.keyAdd(c.date, -1);
    if (U.daysBetween(c.real, prev) < -1) return;
    V.go(prev === c.real ? '#/today' : '#/today/' + prev);
  };
  V.actions['date-next'] = function () {
    var c = ctx(); var next = U.keyAdd(c.date, 1);
    if (U.daysBetween(c.real, next) > 1) return;
    V.go(next === c.real ? '#/today' : '#/today/' + next);
  };
  V.actions['date-today'] = function () { V.go('#/today'); };

  /* ---------------- task actions ---------------- */
  V.actions['task-edit-start'] = function (el) {
    if (ctx().mode === 'yesterday') { V.toast('昨天只读'); return; }
    V.ui.editingTask = el.getAttribute('data-id');
    V.ui.focusSel = '.t-edit-input';
    V.render();
  };
  V.actions['task-toggle'] = function (el) {
    if (ctx().mode !== 'today') { V.toast(ctx().mode === 'tomorrow' ? '明天还不能勾选，留到当天完成' : '昨天只读，完成情况已记录'); return; }
    var id = el.getAttribute('data-id');
    var t = st.toggleTask(id);
    V.render();
    if (t) V.toast(t.status === 'done' ? '已完成：' + t.title : '已恢复：' + t.title, {
      action: '撤销', onAction: function () { st.toggleTask(id); V.render(); }
    });
  };
  V.actions['task-menu'] = function (el) { V.openTaskMenu(el.getAttribute('data-id'), el); };
  V.actions['menu-date-change'] = function (input) {
    var id = input.getAttribute('data-id');
    if (!input.value) return;
    st.updateTask(id, { plannedDate: input.value });
    V.closeMenu(); V.render();
    V.toast('已改到 ' + U.fmtMDCN(input.value));
  };
  V.actions['task-move'] = function (el) {
    var id = el.getAttribute('data-id'), which = el.getAttribute('data-date');
    var t = st.taskById(id); if (!t) return;
    var old = t.plannedDate;
    var to = which === 'today' ? st.today() : which === 'tomorrow' ? U.keyAdd(st.today(), 1) : U.keyAdd(U.weekStartKey(st.today()), 7);
    st.updateTask(id, { plannedDate: to });
    V.closeMenu(); V.render();
    V.toast('已改到 ' + U.humanDay(to, st.today()), {
      action: '撤销', onAction: function () { st.updateTask(id, { plannedDate: old }); V.render(); }
    });
  };
  V.actions['task-prio'] = function (el) {
    var id = el.getAttribute('data-id');
    var old = (st.taskById(id) || {}).priority || 0;
    st.updateTask(id, { priority: Number(el.getAttribute('data-value')) || 0 });
    V.closeMenu(); V.render();
    V.toast('优先级已更新', { action: '撤销', onAction: function () { st.updateTask(id, { priority: old }); V.render(); } });
  };
  V.actions['task-dup'] = function (el) {
    var t = st.taskById(el.getAttribute('data-id')); if (!t) return;
    var c = ctx();
    st.addTask({ title: t.title, plannedDate: c.mode === 'tomorrow' ? c.date : st.today(), priority: t.priority, tags: (t.tags || []).slice(), estimateMin: t.estimateMin, longTaskId: t.longTaskId });
    V.closeMenu(); V.render(); V.toast('已复制');
  };
  V.actions['task-del'] = function (el) {
    var id = el.getAttribute('data-id');
    var t = st.taskById(id); if (!t) return;
    V.closeMenu();
    V.confirmDialog({
      title: '删除任务？', body: '「' + t.title + '」会进入回收站，30 天后清理。', confirm: '删除', danger: true,
      onConfirm: function () {
        st.deleteTask(id); V.render();
        V.toast('已删除', { action: '撤销', onAction: function () { st.restoreTask(id); V.render(); } });
      }
    });
  };
  V.actions['task-link-long'] = function (el) {
    var id = el.getAttribute('data-id');
    var t = st.taskById(id); if (!t) return;
    V.closeMenu();
    var lts = V.d().longTasks.filter(function (x) { return x.status !== 'done' && !x.deletedAt; });
    var list = lts.map(function (lt) {
      var subs = st.subsOf(lt.id).filter(function (s) { return !s.deletedAt; });
      var done = subs.filter(function (s) { return s.status === 'done'; }).length;
      return '<button class="pick-item" data-act="task-link-pick" data-id="' + V.esc(id) + '" data-lt="' + V.esc(lt.id) + '">' +
        '<span class="lt-dot" style="background:' + V.esc(lt.color || '#2f6b5a') + '"></span>' +
        '<span class="pick-main">' + V.esc(lt.title) + '</span>' +
        '<span class="muted">' + done + ' / ' + subs.length + ' 子任务</span></button>';
    }).join('');
    V.showModal({
      title: '链接长期任务', hideConfirm: true, hideCancel: true,
      body: '<p class="modal-text">把「' + V.esc(t.title) + '」链接到长期任务下的一个子任务。任务仍留在行动清单，日期、完成状态与补充描述双向同步。</p>' +
        '<div class="pick-list">' + (list || '<p class="empty-line">还没有进行中的长期任务，请先到「长期任务」页新建。</p>') + '</div>' +
        (t.longTaskId ? (function () {
          var cur = t.subTaskId ? st.S.data.subTasks.find(function (x) { return x.id === t.subTaskId && !x.deletedAt; }) : null;
          var label = cur && cur.linkCreated ? '取消当前链接（自动创建的子任务会一并删除）' : '取消当前链接（任务与子任务都保留）';
          return '<button class="pick-item new" data-act="task-unlink-long" data-id="' + V.esc(id) + '">' + label + '</button>';
        })() : '')
    });
  };
  V.actions['task-link-pick'] = function (el) {
    var id = el.getAttribute('data-id'), ltId = el.getAttribute('data-lt');
    var t = st.taskById(id), lt = st.longById(ltId);
    if (!t || !lt) return;
    var subs = st.subsOf(ltId).filter(function (s) { return !s.deletedAt; }).sort(function (a, b) {
      if (a.status !== b.status) return a.status === 'done' ? 1 : -1;
      return String(a.sortKey || '').localeCompare(String(b.sortKey || ''));
    });
    var list = subs.map(function (s) {
      var linked = t.subTaskId === s.id;
      return '<button class="pick-item' + (linked ? ' is-linked' : '') + '" data-act="task-link-sub" data-id="' + V.esc(id) + '" data-lt="' + V.esc(ltId) + '" data-sub="' + V.esc(s.id) + '">' +
        '<span class="pick-check">' + (s.status === 'done' ? V.icon('check', 12) : '') + '</span>' +
        '<span class="pick-main">' + V.esc(s.title) + '</span>' +
        (s.dueDate ? '<span class="muted">' + U.fmtMD(s.dueDate) + '</span>' : '') +
        (linked ? '<span class="chip soft">当前</span>' : '') + '</button>';
    }).join('');
    V.showModal({
      title: '选择子任务', hideConfirm: true, hideCancel: true,
      body: '<p class="modal-text">「' + V.esc(lt.title) + '」· 链接后会同步完成状态与日期。</p>' +
        '<div class="pick-list">' + (list || '<p class="empty-line">这个长期任务还没有子任务。</p>') + '</div>' +
        '<button class="pick-item new" data-act="task-link-sub" data-id="' + V.esc(id) + '" data-lt="' + V.esc(ltId) + '" data-sub="">＋ 新建子任务「' + V.esc(t.title) + '」</button>' +
        '<button class="pick-item" data-act="task-link-long" data-id="' + V.esc(id) + '">← 重新选择长期任务</button>'
    });
  };
  V.actions['task-link-sub'] = function (el) {
    var id = el.getAttribute('data-id'), ltId = el.getAttribute('data-lt'), subId = el.getAttribute('data-sub');
    var t = st.taskById(id), lt = st.longById(ltId);
    if (!t || !lt) return;
    var s, oldSub = null;
    if (t.subTaskId) oldSub = st.S.data.subTasks.find(function (x) { return x.id === t.subTaskId && !x.deletedAt; }) || null;
    if (subId) {
      s = st.S.data.subTasks.find(function (x) { return x.id === subId && !x.deletedAt; });
      if (!s) { V.toast('子任务不存在'); return; }
      var other = st.tasks().find(function (x) { return x.subTaskId === subId && x.id !== t.id && !x.deletedAt; });
      if (other) { V.toast('该子任务已链接到「' + other.title + '」'); return; }
    } else {
      s = st.addSubTask(ltId, t.title, { dueDate: t.plannedDate || null, weight: 1, note: t.note || '', linkCreated: true });
      if (!s) { V.toast('新建子任务失败'); return; }
      if (oldSub && oldSub.id !== s.id && oldSub.linkCreated) st.deleteSubTask(oldSub.id);
    }
    if (subId) {
      s.linkCreated = false;
      s.note = t.note || '';
    }
    st.updateTask(t.id, { longTaskId: ltId, subTaskId: s.id });
    s.dueDate = t.plannedDate || null;
    if (t.status === 'done' && s.status !== 'done') st.toggleSubTask(s.id);
    else if (s.status === 'done' && t.status !== 'done') st.toggleTask(t.id);
    V.closeModal(); V.render();
    V.toast('已链接到「' + lt.title + ' · ' + s.title + '」');
  };
  V.actions['task-unlink-long'] = function (el) {
    var id = el.getAttribute('data-id');
    var t = st.taskById(id); if (!t) return;
    var s = t.subTaskId ? st.S.data.subTasks.find(function (x) { return x.id === t.subTaskId && !x.deletedAt; }) : null;
    function doUnlink() {
      var res = st.unlinkTask(id);
      V.closeMenu(); V.closeModal(); V.render();
      if (res && res.removedSubtask) V.toast('已取消链接，并删除自动创建的子任务「' + res.removedSubtask.title + '」');
      else V.toast('已取消链接，任务与子任务都保留');
    }
    V.closeMenu();
    if (s && s.linkCreated) {
      V.showModal({
        title: '取消长期任务链接？', confirmLabel: '取消链接并删除', danger: true,
        body: '<p class="modal-text">任务会保留在行动清单；为这次链接自动创建的子任务「' + V.esc(s.title) + '」会被删除。</p>',
        onConfirm: doUnlink
      });
    } else {
      doUnlink();
    }
  };
  V.actions['hint-jump'] = function () {
    var g = document.getElementById('group-overdue');
    if (g) g.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  V.actions['group-toggle'] = function (el) {
    if (el.getAttribute('data-key') === 'done') L.doneOpen = !L.doneOpen;
    else L.inboxOpen = !L.inboxOpen;
    V.render();
  };

  /* ---------------- routine actions ---------------- */
  V.actions['routine-toggle'] = function (el) {
    if (ctx().mode !== 'today') { V.toast('节律只在今天打卡'); return; }
    var id = el.getAttribute('data-id');
    var date = el.getAttribute('data-date') || st.today();
    var c = st.checkinOf(id, date);
    var wasSkipped = c && c.status === 'skipped';
    if (wasSkipped) { st.skipRoutine(id, date); st.toggleCheckin(id, date); }
    else st.toggleCheckin(id, date);
    V.render();
    V.toast(wasSkipped ? '已改为完成' : '节律已更新', {
      action: '撤销', onAction: function () {
        var cc = st.checkinOf(id, date);
        if (cc && cc.status === 'done') st.toggleCheckin(id, date);
        V.render();
      }
    });
  };
  V.actions['routine-dot'] = function (el) {
    var id = el.getAttribute('data-id'), date = el.getAttribute('data-date');
    if (date > st.today()) return;
    var c = st.checkinOf(id, date);
    if (c && c.status === 'skipped') { st.skipRoutine(id, date); st.toggleCheckin(id, date); }
    else st.toggleCheckin(id, date);
    V.render();
    V.toast(U.fmtMDCN(date) + ' 已更新');
  };
  V.actions['routine-expand'] = function (el) {
    var id = el.getAttribute('data-id');
    L.expanded[id] = !L.expanded[id];
    V.render();
  };
  V.actions['routine-skip'] = function (el) {
    var id = el.getAttribute('data-id');
    st.skipRoutine(id, st.today());
    V.render();
    V.toast('今天跳过，不计入达成率', { action: '撤销', onAction: function () { st.skipRoutine(id, st.today()); V.render(); } });
  };
  V.actions['focus-shuffle'] = function () {
    L.promptShift++;
    var ft = document.getElementById('focus-text');
    var c = ctx();
    if (ft) ft.setAttribute('placeholder', promptOf(c.date, c.mode));
  };

  /* ---------------- routine manager ---------------- */
  function routineFormHTML(r) {
    r = r || {};
    var sch = r.schedule || { type: 'daily', days: [], times: 3 };
    var days = [1, 2, 3, 4, 5, 6, 7].map(function (n) {
      var on = (sch.days || []).indexOf(n) >= 0;
      return '<label class="wd' + (on ? ' on' : '') + '"><input type="checkbox" class="rm-day" value="' + n + '"' + (on ? ' checked' : '') + '>' +
        '周' + '一二三四五六日'[n - 1] + '</label>';
    }).join('');
    var type = sch.type || 'daily';
    return '<div class="rm-form" data-id="' + V.esc(r.id || '') + '">' +
      '<div class="rm-row"><label>名称<input id="rm-title" maxlength="20" value="' + V.esc(r.title || '') + '" placeholder="例如：晨间阅读"></label>' +
      '<label class="rm-icon">图标<input id="rm-icon" maxlength="4" value="' + V.esc(r.icon || '') + '" placeholder="📖"></label></div>' +
      '<div class="rm-row"><label>时段<select id="rm-slot">' +
      ['morning:早晨', 'evening:晚上', 'anytime:随时'].map(function (x) { var k = x.split(':')[0]; return '<option value="' + k + '"' + (r.timeSlot === k ? ' selected' : '') + '>' + x.split(':')[1] + '</option>'; }).join('') +
      '</select></label><label>频率<select id="rm-type">' +
      ['daily:每天', 'weekly:每周固定几天', 'timesPerWeek:每周 N 次'].map(function (x) { var k = x.split(':')[0]; return '<option value="' + k + '"' + (type === k ? ' selected' : '') + '>' + x.split(':')[1] + '</option>'; }).join('') +
      '</select></label></div>' +
      '<div class="rm-row rm-weekly" style="' + (type === 'weekly' ? '' : 'display:none') + '"><label>适用星期<span class="rm-days">' + days + '</span></label></div>' +
      '<div class="rm-row rm-times" style="' + (type === 'timesPerWeek' ? '' : 'display:none') + '"><label>每周次数<input id="rm-times" type="number" min="1" max="7" value="' + (sch.times || 3) + '"></label></div>' +
      '<div class="rm-row"><label>开始日期<input id="rm-start" type="date" value="' + V.esc(r.startDate || st.today()) + '"></label>' +
      '<label>结束日期（可空）<input id="rm-end" type="date" value="' + V.esc(r.endDate || '') + '"></label></div>' +
      '<div class="rm-actions"><button class="btn primary" data-act="routine-save">' + (r.id ? '保存修改' : '添加节律') + '</button>' +
      '<button class="btn ghost" data-act="routine-cancel">取消</button></div></div>';
  }

  function openManager() {
    var data = V.d();
    var actives = data.routines.filter(function (r) { return !r.archivedAt; });
    var archived = data.routines.filter(function (r) { return r.archivedAt; });
    var list = actives.map(function (r) {
      return '<div class="rm-item"><span class="r-emoji">' + V.esc(r.icon || '•') + '</span>' +
        '<div class="rm-item-main"><b>' + V.esc(r.title) + '</b><small>' + scheduleText(r.schedule) + ' · ' + (r.startDate || '—') + ' 起</small></div>' +
        '<button class="icon-btn" data-act="routine-edit" data-id="' + V.esc(r.id) + '" aria-label="编辑">' + V.icon('edit', 16) + '</button>' +
        '<button class="icon-btn" data-act="routine-archive" data-id="' + V.esc(r.id) + '" aria-label="删除">' + V.icon('trash', 16) + '</button></div>';
    }).join('');
    var arch = archived.length ? '<div class="rm-arch"><div class="rm-arch-head">已归档 · 历史打卡会保留</div>' + archived.map(function (r) {
      return '<div class="rm-item is-arch"><span class="r-emoji">' + V.esc(r.icon || '•') + '</span>' +
        '<div class="rm-item-main"><b>' + V.esc(r.title) + '</b><small>' + scheduleText(r.schedule) + '</small></div>' +
        '<button class="link-btn" data-act="routine-restore" data-id="' + V.esc(r.id) + '">恢复</button></div>';
    }).join('') + '</div>' : '';
    V.showModal({
      title: '管理每日节律', wide: true, hideConfirm: true,
      body: '<p class="modal-text">固定任务只在适用日期出现；删除即归档，历史打卡不会被清空。</p>' +
        '<div class="rm-list">' + (list || '<p class="empty-line">还没有节律，先加一个。</p>') + '</div>' +
        '<button class="btn ghost rm-add" data-act="routine-new">＋ 添加固定任务</button>' + arch
    });
  }
  V.actions['routine-manager'] = openManager;
  V.actions['routine-new'] = function () {
    V.showModal({ title: '添加固定任务', wide: true, hideConfirm: true, body: routineFormHTML(null) });
  };
  V.actions['routine-edit'] = function (el) {
    var r = V.d().routines.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!r) return;
    V.showModal({ title: '编辑固定任务', wide: true, hideConfirm: true, body: routineFormHTML(r) });
  };
  V.actions['routine-save'] = function () {
    function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
    var days = [].slice.call(document.querySelectorAll('.rm-day')).filter(function (x) { return x.checked; }).map(function (x) { return Number(x.value); });
    var fields = {
      title: (val('rm-title') || '').trim(),
      icon: (val('rm-icon') || '').trim(),
      timeSlot: val('rm-slot'),
      schedule: { type: val('rm-type'), days: days, times: Number(val('rm-times')) || 1 },
      startDate: val('rm-start') || st.today(),
      endDate: val('rm-end') || null
    };
    var id = (document.querySelector('.rm-form') || {}).getAttribute ? document.querySelector('.rm-form').getAttribute('data-id') : '';
    var res = id ? st.updateRoutine(id, fields) : st.addRoutine(fields);
    if (!res.ok) { V.toast(res.reason); return; }
    V.closeModal(); V.render();
    V.toast(id ? '节律已更新' : '节律已添加');
  };
  V.actions['routine-cancel'] = openManager;
  V.actions['routine-archive'] = function (el) {
    var id = el.getAttribute('data-id');
    var r = V.d().routines.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    V.confirmDialog({
      title: '删除这个节律？', body: '「' + r.title + '」将归档，历史打卡保留，可在管理面板恢复。', confirm: '删除', danger: true,
      onConfirm: function () {
        st.archiveRoutine(id); V.render();
        V.toast('已归档', { action: '撤销', onAction: function () { st.restoreRoutine(id); V.render(); } });
      }
    });
  };
  V.actions['routine-restore'] = function (el) {
    st.restoreRoutine(el.getAttribute('data-id'));
    V.closeModal(); V.render(); V.toast('已恢复');
  };

  /* ---------------- help ---------------- */
  V.actions['help'] = function () {
    V.showModal({
      title: '键盘快捷键', hideCancel: true, confirmLabel: '知道了',
      body: '<div class="shortcut-list">' +
        [['N 或 /', '聚焦到快速添加'], ['Enter', '保存任务并继续输入'], ['⌘ / Ctrl + Enter', '保存并收起输入'], ['Esc', '取消 / 关闭弹层'],
        ['G 然后 T', '去今天'], ['G 然后 W', '去本周'], ['G 然后 L', '去长期任务'], ['?', '打开这张表']]
          .map(function (x) { return '<div class="sc-row"><kbd>' + x[0] + '</kbd><span>' + x[1] + '</span></div>'; }).join('') +
        '</div>'
    });
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'rm-type') {
        var weekly = document.querySelector('.rm-weekly'), times = document.querySelector('.rm-times');
        if (weekly) weekly.style.display = e.target.value === 'weekly' ? '' : 'none';
        if (times) times.style.display = e.target.value === 'timesPerWeek' ? '' : 'none';
      }
      if (e.target && e.target.classList && e.target.classList.contains('rm-day')) {
        e.target.parentNode.classList.toggle('on', e.target.checked);
      }
    });
  }
})();
