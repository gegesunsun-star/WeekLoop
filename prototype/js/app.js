/* WeekLoop prototype — shell, router, shared components. */
(function (global) {
  'use strict';
  var WL = global.WL = global.WL || {};
  var U = WL.util, st = WL.store;
  var V = WL.view = { actions: {}, pages: WL.pages = {} };
  var ui = { focusSel: null, lastKey: null, modal: null, toastTimer: null, toastDismiss: null };

  V.ui = ui;
  V.d = function () { return st.S.data; };
  V.esc = function (s) { return U.escapeHTML(s); };
  V.U = U;
  V.st = st;
  V.P = WL.parse;
  V.route = parseRoute;

  function iconSVG(paths, size) {
    return '<svg class="ico" width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  }
  var ICONS = {
    check: '<path d="M20 6L9 17l-5-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    link: '<path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    chevronLeft: '<path d="M15 18l-6-6 6-6"/>',
    chevronRight: '<path d="M9 18l6-6-6-6"/>',
    chevronDown: '<path d="M6 9l6 6 6-6"/>',
    more: '<circle cx="5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
    flame: '<path d="M12 3c1 4-3 5-3 9a3 3 0 0 0 6 0c0-1.5-.7-2.6-1.4-3.4C15.8 9 18 11 18 14a6 6 0 0 1-12 0c0-5 4-7 6-11z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    star: '<path d="M12 3.5l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.9l6.1-.8z"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 20h16"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowUpRight: '<path d="M7 17L17 7M8 7h9v9"/>',
    inbox: '<path d="M4 13l2.5-7h11L20 13"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M3 14h5l1 2h6l1-2h5"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
    edit: '<path d="M4 20h4l11-11a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5 4 20z"/>',
    pause: '<rect x="7" y="5" width="3.5" height="14" rx="1"/><rect x="13.5" y="5" width="3.5" height="14" rx="1"/>',
    play: '<path d="M7 5l12 7-12 7z"/>',
    flag: '<path d="M5 21V4h9l-1 3h6l-2 5 2 5h-9l-1-3H5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
  };
  V.icon = function (name, size) { return iconSVG(ICONS[name] || '', size); };

  V.fmtMin = function (n) {
    n = Number(n) || 0; if (n <= 0) return '';
    if (n < 60) return n + ' 分钟';
    var h = Math.floor(n / 60), m = n % 60;
    return m ? h + ' 小时 ' + m + ' 分' : h + ' 小时';
  };
  V.fmtTime = function (iso) {
    if (!iso) return '';
    var m = String(iso).match(/T(\d{2}):(\d{2})/);
    return m ? m[1] + ':' + m[2] : '';
  };
  V.priorityChip = function (p) {
    if (!p) return '';
    var cls = 'p' + p;
    return '<span class="pchip ' + cls + '">P' + p + '</span>';
  };
  V.slotLabel = function (s) { return { morning: '早晨', evening: '晚上', anytime: '随时' }[s] || '随时'; };

  V.go = function (hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  };
  V.download = function (name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  };

  /* ---------------- toast ---------------- */
  V.toast = function (msg, opts) {
    opts = opts || {};
    var root = document.getElementById('toast-root');
    if (!root) return;
    if (ui.toastDismiss) ui.toastDismiss();
    root.innerHTML = '';
    var el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<span class="toast-msg">' + V.esc(msg) + '</span>' +
      (opts.action ? '<button class="toast-btn" data-act="toast-action">' + V.esc(opts.action) + '</button>' : '');
    root.appendChild(el);
    function dismiss() {
      if (!el.parentNode) return;
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
      ui.toastDismiss = null;
    }
    ui.toastDismiss = dismiss;
    V.actions['toast-action'] = function () { dismiss(); if (opts.onAction) opts.onAction(); };
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(dismiss, opts.duration || 5200);
    requestAnimationFrame(function () { el.classList.add('in'); });
  };

  /* ---------------- modal ---------------- */
  V.showModal = function (o) {
    ui.modal = o;
    var root = document.getElementById('modal-root');
    root.innerHTML =
      '<div class="overlay" data-act="modal-close"></div>' +
      '<div class="modal' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h3>' + V.esc(o.title || '') + '</h3>' +
      '<button class="icon-btn" data-act="modal-close" aria-label="关闭">' + V.icon('x', 18) + '</button></div>' +
      '<div class="modal-body">' + (o.body || '') + '</div>' +
      '<div class="modal-foot">' +
      (o.hideCancel ? '' : '<button class="btn ghost" data-act="modal-close">取消</button>') +
      (o.hideConfirm ? '' : '<button class="btn ' + (o.danger ? 'danger' : 'primary') + '" data-act="modal-confirm">' + V.esc(o.confirmLabel || '确定') + '</button>') +
      '</div></div>';
    var first = root.querySelector('input,textarea,select');
    if (first) setTimeout(function () { first.focus(); }, 30);
  };
  V.closeModal = function () {
    ui.modal = null;
    var root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  };
  V.confirmDialog = function (o) {
    V.showModal({
      title: o.title, body: '<p class="modal-text">' + V.esc(o.body || '') + '</p>',
      confirmLabel: o.confirm || '确定', danger: !!o.danger, onConfirm: o.onConfirm
    });
  };

  /* ---------------- task menu ---------------- */
  V.closeMenu = function () {
    var root = document.getElementById('menu-root');
    if (root) root.innerHTML = '';
  };
  V.openTaskMenu = function (id, anchor) {
    var t = st.taskById(id);
    if (!t) return;
    if (!anchor) return;
    V.closeMenu();
    var menu = document.createElement('div');
    menu.className = 'menu-pop';
    menu.innerHTML =
      '<div class="menu-head">改期</div>' +
      '<div class="menu-quick">' +
      '<button data-act="task-move" data-id="' + V.esc(id) + '" data-date="today">今天</button>' +
      '<button data-act="task-move" data-id="' + V.esc(id) + '" data-date="tomorrow">明天</button>' +
      '<button data-act="task-move" data-id="' + V.esc(id) + '" data-date="nextmon">下周一</button>' +
      '</div>' +
      '<input type="date" class="menu-date" data-menu-date data-id="' + V.esc(id) + '" value="' + V.esc(t.plannedDate || '') + '" aria-label="自定义日期">' +
      '<div class="menu-head">优先级</div>' +
      '<div class="menu-quick">' +
      '<button data-act="task-prio" data-id="' + V.esc(id) + '" data-value="1">P1 最高</button>' +
      '<button data-act="task-prio" data-id="' + V.esc(id) + '" data-value="2">P2</button>' +
      '<button data-act="task-prio" data-id="' + V.esc(id) + '" data-value="3">P3</button>' +
      '<button data-act="task-prio" data-id="' + V.esc(id) + '" data-value="0">无</button>' +
      '</div>' +
      '<div class="menu-sep"></div>' +
      '<button class="menu-item" data-act="task-note" data-id="' + V.esc(id) + '">' + V.icon('edit', 15) + ' 补充描述</button>' +
      '<div class="menu-head">开始番茄</div>' +
      '<div class="menu-quick">' +
      '<button data-act="pomo-start" data-id="' + V.esc(id) + '" data-min="15">15 分钟</button>' +
      '<button data-act="pomo-start" data-id="' + V.esc(id) + '" data-min="25">25 分钟</button>' +
      '<button data-act="pomo-start" data-id="' + V.esc(id) + '" data-min="45">45 分钟</button>' +
      '</div>' +
      '<button class="menu-item" data-act="task-dup" data-id="' + V.esc(id) + '">' + V.icon('copy', 15) + ' 复制任务</button>' +
      '<button class="menu-item" data-act="task-link-long" data-id="' + V.esc(id) + '">' + V.icon('target', 15) + ' 链接长期任务</button>' +
      (t.longTaskId ? '<button class="menu-item" data-act="task-unlink-long" data-id="' + V.esc(id) + '">' + V.icon('link', 15) + ' 取消长期任务链接</button>' : '') +
      '<button class="menu-item danger" data-act="task-del" data-id="' + V.esc(id) + '">' + V.icon('trash', 15) + ' 删除</button>';
    document.getElementById('menu-root').appendChild(menu);
    var r = anchor.getBoundingClientRect();
    var mw = menu.offsetWidth, mh = menu.offsetHeight;
    var left = Math.max(12, Math.min(r.right - mw, window.innerWidth - mw - 12));
    var top = r.bottom + 8;
    if (top + mh > window.innerHeight - 12) top = Math.max(12, r.top - mh - 8);
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    requestAnimationFrame(function () { menu.classList.add('in'); });
  };

  /* ---------------- task row ---------------- */
  V.taskRow = function (t, opts) {
    opts = opts || {};
    var today = opts.viewDate || st.today();
    var overdue = !opts.past && opts.mode !== 'tomorrow' && t.status !== 'done' && t.plannedDate && t.plannedDate < today;
    var cls = ['task'];
    if (t.status === 'done') cls.push('done');
    if (overdue) cls.push('overdue');
    if (t.status === 'doing') cls.push('doing');
    if (opts.compact) cls.push('compact');
    var meta = [];
    if (t.tags && t.tags.length) t.tags.forEach(function (tag) { meta.push('<span class="tag">#' + V.esc(tag) + '</span>'); });
    if (t.estimateMin) meta.push('<span class="meta-i">' + V.icon('clock', 12) + V.fmtMin(t.estimateMin) + '</span>');
    if (t.longTaskId) {
      var lt = st.longById(t.longTaskId);
      if (lt) meta.push('<span class="meta-i lt">' + V.icon('target', 12) + V.esc(lt.title) + '</span>');
    }
    if (opts.showDate && t.plannedDate) {
      var label = U.humanDay(t.plannedDate, today);
      meta.push('<span class="date-badge' + (overdue ? ' bad' : '') + '">' + label + '</span>');
    }
    var titleHTML = ui.editingTask === t.id && !opts.compact
      ? '<input class="t-edit-input" data-id="' + V.esc(t.id) + '" value="' + V.esc(t.title) + '" aria-label="任务标题">'
      : '<div class="t-title" data-id="' + V.esc(t.id) + '" title="双击编辑">' + V.esc(t.title) + (t.status === 'doing' ? '<span class="doing-dot" title="进行中"></span>' : '') + '</div>';
    return '<div class="' + cls.join(' ') + '" data-id="' + V.esc(t.id) + '">' +
      (opts.locked
        ? '<span class="t-check is-locked" title="切换到今天后可勾选">' + V.icon('lock', 12) + '</span>'
        : '<button class="t-check" data-act="task-toggle" data-id="' + V.esc(t.id) + '" aria-label="完成">' + V.icon('check', 13) + '</button>') +
      '<div class="t-body">' + titleHTML +
      (meta.length ? '<div class="t-meta">' + meta.join('') + '</div>' : '') +
      (t.note && !opts.compact ? '<div class="t-note">' + V.esc(t.note) + '</div>' : '') +
      '</div>' +
      (t.status === 'done' && t.completedAt ? '<span class="t-time">' + V.fmtTime(t.completedAt) + '</span>' : '') +
      (t.status !== 'done' && !opts.readonly && !opts.locked ? '<button class="t-pomo" data-act="pomo-start" data-id="' + V.esc(t.id) + '" title="开始番茄">' + V.icon('clock', 15) + '</button>' : '') +
      (!opts.readonly ? '<button class="t-more" data-act="task-menu" data-id="' + V.esc(t.id) + '" aria-label="更多">' + V.icon('more', 16) + '</button>' : '') +
      '</div>';
  };


  /* ---------------- date view + pomodoro ---------------- */
  function viewDateOf(route) {
    if (route && route.date) {
      var diff = U.daysBetween(st.today(), route.date);
      if (diff >= -1 && diff <= 1) return route.date;
    }
    return st.today();
  }
  function viewModeOf(dateKey) {
    var diff = U.daysBetween(st.today(), dateKey);
    return diff < 0 ? 'yesterday' : diff > 0 ? 'tomorrow' : 'today';
  }
  V.viewDate = viewDateOf;
  V.viewMode = viewModeOf;

  ui.pomo = null;
  function pad2(n) { return String(n).padStart(2, '0'); }
  function clockOf(ms) { var d = new Date(ms); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function pomoRender() {
    var root = document.getElementById('pomo-root');
    if (!root) return;
    var p = ui.pomo;
    if (!p) { root.innerHTML = ''; return; }
    var done = p.state === 'done';
    var left = Math.max(0, Math.round((p.endsAt - Date.now()) / 1000));
    var total = p.plannedMin * 60;
    var pct = done ? 100 : Math.max(0, Math.min(100, Math.round((1 - left / total) * 100)));
    root.innerHTML = '<div class="pomo' + (done ? ' is-done' : '') + '">' +
      '<div class="pomo-ring" style="--pct:' + pct + '"><div class="pomo-clock">' +
      (done ? V.icon('check', 22) : '<b>' + pad2(Math.floor(left / 60)) + '</b><span>:</span><b>' + pad2(left % 60) + '</b>') +
      '</div></div>' +
      '<div class="pomo-info">' +
      '<div class="pomo-kicker">' + (done ? '完成一个番茄' : '专注中') + '</div>' +
      '<div class="pomo-title">' + V.esc(p.title || '自由专注') + '</div>' +
      '<div class="pomo-sub">' + (done ? (p.actualMin || p.plannedMin) + ' 分钟已记录' : '计划 ' + p.plannedMin + ' 分钟 · 约 ' + clockOf(p.endsAt) + ' 结束') + '</div>' +
      '<div class="pomo-acts">' + (done
        ? '<button class="btn mini primary" data-act="pomo-dismiss">知道了</button>'
        : '<button class="btn mini ghost" data-act="pomo-abandon">放弃</button><button class="btn mini" data-act="pomo-finish">提前完成</button>') +
      '</div></div></div>';
  }
  V.pomoRender = pomoRender;
  V.startPomodoro = function (taskId, minutes) {
    if (ui.pomo) { V.toast('已有一个进行中的番茄'); return; }
    var t = taskId ? st.taskById(taskId) : null;
    var mins = Number(minutes) || Number((st.S.data.settings || {}).focusDefaultMin) || 25;
    ui.pomo = {
      taskId: t ? t.id : null,
      title: t ? t.title : '自由专注',
      plannedMin: mins,
      startedAt: new Date().toISOString(),
      startedAtMs: Date.now(),
      endsAt: Date.now() + mins * 60000,
      state: 'running'
    };
    pomoRender();
    V.toast('番茄钟开始 · ' + mins + ' 分钟');
  };
  function settlePomodoro(early) {
    var p = ui.pomo;
    if (!p || p.state === 'done') return;
    var elapsed = Math.round((Date.now() - p.startedAtMs) / 60000);
    var actual = Math.max(1, Math.min(p.plannedMin, elapsed || 1));
    st.recordFocus({
      date: st.today(), taskId: p.taskId || undefined, plannedMin: p.plannedMin,
      startedAt: p.startedAt, endedAt: new Date().toISOString(), actualMin: early ? actual : p.plannedMin
    });
    p.actualMin = early ? actual : p.plannedMin;
    p.state = 'done';
    pomoRender();
    V.toast('专注记录 +' + p.actualMin + ' 分钟');
    try {
      if ((st.S.data.settings || {}).focusSound !== false) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          var ac = new AC(), o = ac.createOscillator(), g = ac.createGain();
          o.type = 'sine'; o.frequency.value = 720;
          g.gain.setValueAtTime(0.0001, ac.currentTime);
          g.gain.exponentialRampToValueAtTime(0.12, ac.currentTime + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.5);
          o.connect(g); g.connect(ac.destination);
          o.start(); o.stop(ac.currentTime + 0.52);
          setTimeout(function () { try { ac.close(); } catch (e) { } }, 800);
        }
      }
    } catch (e) { }
  }
  function pomoTick() {
    var p = ui.pomo;
    if (!p || p.state !== 'running') return;
    if (Date.now() >= p.endsAt) { settlePomodoro(false); return; }
    var root = document.getElementById('pomo-root');
    if (root) pomoRender();
  }
  V.actions['pomo-free'] = function () { V.startPomodoro(null, null); };
  V.actions['pomo-start'] = function (el) { V.startPomodoro(el.getAttribute('data-id'), Number(el.getAttribute('data-min')) || 25); };
  V.actions['pomo-finish'] = function () { settlePomodoro(true); };
  V.actions['pomo-abandon'] = function () { ui.pomo = null; pomoRender(); V.toast('已放弃本次专注，不计入统计'); };
  V.actions['pomo-dismiss'] = function () { ui.pomo = null; pomoRender(); };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', pomoTick);
    setInterval(pomoTick, 1000);
  }

  V.actions['task-note'] = function (el) {
    var t = st.taskById(el.getAttribute('data-id'));
    if (!t) return;
    V.closeMenu();
    V.showModal({
      title: '补充描述',
      body: '<textarea id="note-input" class="field-input note-input" maxlength="500" rows="5" placeholder="补充上下文、链接或下一步动作…">' + V.esc(t.note || '') + '</textarea>' +
        '<p class="modal-hint">最多 500 字，只在任务行显示摘要，不影响统计。</p>',
      confirmLabel: '保存',
      onConfirm: function () {
        var v = (document.getElementById('note-input').value || '').trim();
        st.updateTask(t.id, { note: v || null });
        V.render();
        V.toast(v ? '补充描述已保存' : '补充描述已清除');
      }
    });
  };

  /* ---------------- sidebar & shell ---------------- */
  function navItem(route, name, href, label, iconName) {
    var active = route.name === name;
    var badge = '';
    if (name === 'today') {
      var od = st.overdueTasks().length;
      if (od) badge = '<span class="nav-badge bad">' + od + '</span>';
      else {
        var n = st.tasksOn(st.today()).filter(function (t) { return t.status !== 'done'; }).length;
        if (n) badge = '<span class="nav-badge">' + n + '</span>';
      }
    }
    return '<a class="nav-item' + (active ? ' active' : '') + '" href="' + href + '">' +
      '<span class="nav-ico">' + V.icon(iconName, 19) + '</span><span>' + label + '</span>' + badge + '</a>';
  }

  V.sidebar = function (route) {
    var t = st.today(), wk = st.currentWeek(), m = st.weekMetrics(wk);
    var d = V.d();
    var name = (d.settings && d.settings.userName) || '你';
    var daysLeft = 7 - (U.dow(t) || 7);
    return '<aside class="sidebar">' +
      '<a class="brand" href="#/today"><span class="brand-mark">' + V.icon('check', 16) + '</span>' +
      '<span class="brand-text">WeekLoop<small>周计划</small></span></a>' +
      '<nav class="nav">' +
      navItem(route, 'today', '#/today', '今天', 'sun') +
      navItem(route, 'week', '#/week', '本周', 'calendar') +
      navItem(route, 'long', '#/long', '长期任务', 'target') +
      navItem(route, 'settings', '#/settings', '设置', 'gear') +
      '</nav>' +
      '<div class="side-week">' +
      '<div class="side-week-top"><span>第 ' + U.weekNumber(wk) + ' 周</span><span class="muted">' + (daysLeft > 0 ? '还剩 ' + daysLeft + ' 天' : '本周最后一天') + '</span></div>' +
      '<div class="bar thin"><i style="width:' + (m.rate == null ? 0 : m.rate) + '%"></i></div>' +
      '<div class="side-week-foot"><span>完成率 ' + (m.rate == null ? '—' : m.rate + '%') + '</span><span>' + name + ' · 本地模式</span></div>' +
      '</div>' +
      '<div class="side-foot">' +
      '<div class="demo-box">' +
      '<div class="demo-head"><span>' + V.icon('spark', 14) + ' 演示</span><span class="demo-date">' + U.fmtMD(t) + ' ' + U.weekdayCN(t) + '</span></div>' +
      '<div class="demo-row">' +
      '<button class="mini-btn" data-act="demo-prev" title="回到上一周">‹ 上一周</button>' +
      '<button class="mini-btn" data-act="demo-next" title="快进一周">下一周 ›</button>' +
      '</div>' +
      (st.S.data.clockOffsetDays ? '<button class="link-btn" data-act="demo-reset">回到真实今天</button>' : '<p class="demo-hint">快进一周，观察周计划如何自动生成。</p>') +
      '</div>' +
      '<div class="side-links">' +
      '<button class="icon-btn" data-act="theme-cycle" aria-label="切换主题">' + V.icon('moon', 17) + '</button>' +
      '<button class="icon-btn" data-act="help" aria-label="快捷键">?</button>' +
      '<span class="side-ver">原型 v1.3</span>' +
      '</div></div></aside>';
  };

  /* ---------------- routing / render ---------------- */
  function parseRoute() {
    var raw = (location.hash || '#/today').replace(/^#\/?/, '');
    var parts = raw.split('/').filter(Boolean);
    var name = parts[0] || 'today';
    if (!WL.pages[name]) name = 'today';
    var wk = null, lt = null, date = null;
    if (name === 'week' && parts[1] && /^\d{4}-W\d{2}$/.test(parts[1])) wk = parts[1];
    if (name === 'long' && parts[1]) lt = parts[1];
    if (name === 'today' && parts[1] && /^\d{4}-\d{2}-\d{2}$/.test(parts[1])) date = parts[1];
    return { name: name, wk: wk, lt: lt, date: date, key: location.hash || '#/today' };
  }

  function render() {
    var route = parseRoute();
    if (route.name === 'week') {
      if (!route.wk) route.wk = st.currentWeek();
      if (route.wk === st.currentWeek()) st.ensureWeek(route.wk);
    }
    if (!st.S.data) st.load();
    var page = WL.pages[route.name] || WL.pages.today;
    var scrollY = window.scrollY;
    var same = ui.lastKey === route.key;
    var appEl = document.getElementById('app');
    var offsetBanner = st.S.data.clockOffsetDays
      ? '<div class="demo-banner">' + V.icon('spark', 14) + '<span>演示时间：' + U.fmtMDCN(st.today()) + ' ' + U.weekdayCN(st.today()) + '（真实今天 ' + U.fmtMDCN(U.realTodayKey()) + '）</span><button data-act="demo-reset">回到真实今天</button></div>'
      : '';
    appEl.innerHTML = V.sidebar(route) + '<main class="main">' + offsetBanner + page(route) + '</main>';
    ui.lastKey = route.key;
    applyAppearance();
    if (same) window.scrollTo(0, scrollY); else window.scrollTo(0, 0);
    if (ui.focusSel) {
      var el = document.querySelector(ui.focusSel);
      ui.focusSel = null;
      if (el) {
        el.focus();
        if (el.setSelectionRange && /^(INPUT|TEXTAREA)$/.test(el.tagName)) {
          try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { }
        }
      }
    }
    if (page.after) page.after(route);
  }
  V.render = render;

  /* ---------------- appearance ---------------- */
  function applyAppearance() {
    var s = (st.S.data && st.S.data.settings) || {};
    var theme = s.theme || 'auto';
    if (theme === 'auto') theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-font', s.font || 'md');
    document.documentElement.setAttribute('data-motion', s.motion === false ? 'off' : 'on');
  }
  V.applyAppearance = applyAppearance;

  /* ---------------- events ---------------- */
  function onClick(e) {
    var actEl = e.target.closest('[data-act]');
    var inMenu = e.target.closest('.menu-pop');
    if (!actEl) { V.closeMenu(); return; }
    var act = actEl.getAttribute('data-act');
    if (act === 'menu-stop') { e.stopPropagation(); return; }
    var fn = V.actions[act];
    if (fn) {
      e.preventDefault();
      if (!inMenu) V.closeMenu();
      fn(actEl, e);
      return;
    }
    if (act === 'modal-close' || act === 'modal-cancel') { V.closeModal(); return; }
    if (act === 'modal-confirm') {
      var m = ui.modal;
      if (!m) return;
      var keep = m.onConfirm ? m.onConfirm() : undefined;
      if (keep !== false) V.closeModal();
      return;
    }
    if (act === 'theme-cycle') {
      var cur = (st.S.data.settings.theme || 'auto');
      var next = cur === 'light' ? 'dark' : cur === 'dark' ? 'auto' : 'light';
      st.S.data.settings.theme = next;
      st.save(); render();
      V.toast('主题：' + ({ light: '浅色', dark: '深色', auto: '跟随系统' })[next]);
      return;
    }
    if (act === 'demo-next' || act === 'demo-prev') {
      var delta = act === 'demo-next' ? 1 : -1;
      st.advanceWeek(delta);
      var r = parseRoute();
      if (r.name === 'week') V.go('#/week/' + st.currentWeek()); else render();
      V.toast(delta > 0 ? '已快进一周 · 查看周计划是否自动生成' : '已回到上一周');
      return;
    }
    if (act === 'demo-reset') {
      st.resetClock(); render(); V.toast('已回到真实今天');
      return;
    }
  }

  function onChange(e) {
    var el = e.target;
    if (el.hasAttribute && el.hasAttribute('data-menu-date')) {
      var fn = V.actions['menu-date-change'];
      if (fn) fn(el);
      return;
    }
    var custom = el.getAttribute && el.getAttribute('data-change');
    if (custom && V.actions[custom]) V.actions[custom](el);
  }

  function onDblClick(e) {
    var title = e.target.closest('.t-title');
    if (title && V.actions['task-edit-start']) {
      V.actions['task-edit-start'](title);
    }
  }

  function isTyping(el) {
    return el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
  }

  var gPressed = 0;
  function onKey(e) {
    if (e.key === 'Escape') {
      if (ui.modal) { V.closeModal(); return; }
      if (document.querySelector('.menu-pop')) { V.closeMenu(); return; }
      var r = parseRoute();
      if (r.name === 'long' && r.lt) { V.go('#/long'); return; }
      if (isTyping(document.activeElement)) { document.activeElement.blur(); return; }
      return;
    }
    if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '?') { if (V.actions['help']) V.actions['help'](); return; }
    if (e.key === 'g') { gPressed = Date.now(); return; }
    if (gPressed && Date.now() - gPressed < 900) {
      gPressed = 0;
      if (e.key === 't') { V.go('#/today'); return; }
      if (e.key === 'w') { V.go('#/week'); return; }
      if (e.key === 'l') { V.go('#/long'); return; }
      if (e.key === 's') { V.go('#/settings'); return; }
    }
    if (e.key === 'n' || e.key === '/') {
      e.preventDefault();
      if (parseRoute().name !== 'today') V.go('#/today');
      setTimeout(function () { var q = document.getElementById('qa-input'); if (q) q.focus(); }, 40);
      return;
    }
  }

  /* ---------------- boot ---------------- */
  function boot() {
    st.load();
    st.ensureWeek(st.currentWeek());
    if (!location.hash) location.hash = '#/today';
    window.addEventListener('hashchange', function () { V.closeMenu(); render(); });
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('dblclick', onDblClick);
    document.addEventListener('keydown', onKey);
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChangeMQ = function () { if ((st.S.data.settings.theme || 'auto') === 'auto') applyAppearance(); };
      if (mq.addEventListener) mq.addEventListener('change', onChangeMQ);
    }
    render();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else setTimeout(boot, 0);
  }
})(typeof window !== 'undefined' ? window : globalThis);
