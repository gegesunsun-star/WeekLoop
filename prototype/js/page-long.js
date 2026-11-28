/* WeekLoop prototype — 长期任务 page + drawer. */
(function () {
  'use strict';
  var WL = window.WL, V = WL.view, U = WL.util, st = WL.store;

  var L = { filter: 'all' };
  var STATUS = { active: '进行中', paused: '已暂停', done: '已完成' };

  function ring(pct, color, size) {
    size = size || 54;
    var r = (size - 8) / 2, c = 2 * Math.PI * r;
    var off = c * (1 - U.clamp(pct, 0, 100) / 100);
    return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="5"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + (color || 'var(--accent)') + '" stroke-width="5" stroke-linecap="round" ' +
      'stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' +
      '<text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" class="ring-text">' + pct + '%</text></svg>';
  }

  function daysText(lt) {
    if (lt.status === 'done') return '已完成';
    if (!lt.targetDate) return '未设目标日';
    var diff = U.daysBetween(st.today(), lt.targetDate);
    if (diff === 0) return '今天截止';
    if (diff < 0) return '已超期 ' + (-diff) + ' 天';
    return '还剩 ' + diff + ' 天';
  }

  V.pages.long = function (route) {
    var d = V.d();
    var all = d.longTasks.filter(function (x) { return !x.deletedAt; });
    var filters = [
      { k: 'all', label: '全部', n: all.length },
      { k: 'active', label: '进行中', n: all.filter(function (x) { return x.status === 'active'; }).length },
      { k: 'paused', label: '已暂停', n: all.filter(function (x) { return x.status === 'paused'; }).length },
      { k: 'done', label: '已完成', n: all.filter(function (x) { return x.status === 'done'; }).length }
    ];
    var shown = all.filter(function (x) { return L.filter === 'all' || x.status === L.filter; });
    var order = { active: 0, paused: 1, done: 2 };
    shown.sort(function (a, b) {
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      if (a.targetDate && b.targetDate) return a.targetDate < b.targetDate ? -1 : 1;
      return a.targetDate ? -1 : 1;
    });

    var cards = shown.map(function (lt) {
      var pct = st.longProgress(lt);
      var sp = st.subProgress(lt.id);
      return '<article class="lt-card ' + lt.status + '" data-act="lt-open" data-id="' + V.esc(lt.id) + '" style="--lt-color:' + V.esc(lt.color || '#2f6b5a') + '">' +
        '<div class="lt-top"><span class="status-chip ' + lt.status + '">' + STATUS[lt.status] + '</span>' +
        '<span class="lt-days">' + daysText(lt) + '</span></div>' +
        '<h3>' + V.esc(lt.title) + '</h3>' +
        '<p class="lt-desc">' + V.esc(lt.description || lt.motivation || '还没有描述。') + '</p>' +
        '<div class="lt-progress">' + ring(pct, lt.color) +
        '<div class="lt-progress-info"><span class="lt-subcount">' + sp.done + ' / ' + sp.total + ' 个子任务</span>' +
        '<div class="bar thin"><i style="width:' + pct + '%;background:' + V.esc(lt.color || 'var(--accent)') + '"></i></div>' +
        '<span class="muted">' + (lt.progressMode === 'manual' ? '手动进度' : '按权重自动计算') + '</span></div></div>' +
        '<div class="lt-foot"><span class="muted">' + (lt.targetDate ? '目标 ' + U.fmtMDCN(lt.targetDate) : '') + '</span>' +
        '<span class="lt-link">查看详情 ' + V.icon('arrowRight', 14) + '</span></div>' +
        '</article>';
    }).join('');

    return '<header class="page-head"><div><p class="eyebrow">LONG GAME</p><h1>长期任务</h1>' +
      '<p class="sub">不是这周必须完成的事，但值得持续投入。</p></div>' +
      '<div class="head-actions"><button class="btn primary" data-act="lt-new">' + V.icon('plus', 15) + ' 新建长期任务</button></div></header>' +
      '<div class="filter-row">' + filters.map(function (f) {
        return '<button class="filter' + (L.filter === f.k ? ' on' : '') + '" data-act="lt-filter" data-value="' + f.k + '">' + f.label +
          '<span class="count">' + f.n + '</span></button>';
      }).join('') + '</div>' +
      '<div class="lt-grid">' + (cards || '<div class="empty-state"><div class="empty-ico">' + V.icon('target', 30) + '</div>' +
        '<h3>还没有长期任务</h3><p>把「想多做少」的那件大事拆出第一步，放进这里。</p>' +
        '<button class="btn primary" data-act="lt-new">新建第一个长期任务</button></div>') + '</div>' +
      (route.lt ? drawer(route.lt) : '');
  };

  function drawer(id) {
    var lt = st.longById(id);
    if (!lt || lt.deletedAt) {
      return '<div class="overlay" data-act="drawer-close"></div><aside class="drawer"><p class="empty-line">找不到这个长期任务。</p></aside>';
    }
    var subs = st.subsOf(id);
    var pct = st.longProgress(lt);
    var subRows = subs.map(function (s) {
      var ltTask = st.linkedTaskForSub(s.id);
      var note = s.note || (ltTask && ltTask.note) || '';
      var linkLine = ltTask
        ? '<a class="s-link" href="#/today/' + V.esc(ltTask.plannedDate) + '">' + V.icon('link', 11) +
          ' 行动清单 · ' + V.esc(ltTask.title) + ' · ' + U.fmtMD(ltTask.plannedDate) + ' · ' + (ltTask.status === 'done' ? '已完成' : '待办') + '</a>'
        : '';
      return '<div class="sub-row' + (s.status === 'done' ? ' done' : '') + '">' +
        '<button class="s-check" data-act="sub-toggle" data-id="' + V.esc(s.id) + '" aria-label="完成子任务">' + V.icon('check', 12) + '</button>' +
        '<div class="s-main"><input class="s-title" data-change="sub-title" data-id="' + V.esc(s.id) + '" value="' + V.esc(s.title) + '" aria-label="子任务标题">' +
        '<div class="s-meta"><label>权重 <input type="number" min="1" max="9" class="s-num" data-change="sub-field" data-field="weight" data-id="' + V.esc(s.id) + '" value="' + (s.weight || 1) + '"></label>' +
        '<label>截止 <input type="date" class="s-date" data-change="sub-field" data-field="dueDate" data-id="' + V.esc(s.id) + '" value="' + V.esc(s.dueDate || '') + '"></label></div>' +
        (linkLine || note ? '<div class="s-linkrow">' + linkLine + (note ? '<span class="s-note">' + V.esc(note) + '</span>' : '') + '</div>' : '') +
        '</div>' +
        '<button class="chip-btn" data-act="sub-today" data-id="' + V.esc(s.id) + '"' + (ltTask ? ' disabled' : '') + '>' + (ltTask ? (ltTask.status === 'done' ? '已完成' : '已在清单') : '加入今日') + '</button>' +
        '<button class="icon-btn small" data-act="sub-del" data-id="' + V.esc(s.id) + '" aria-label="删除子任务">' + V.icon('x', 14) + '</button>' +
        '</div>';
    }).join('');

    return '<div class="overlay" data-act="drawer-close"></div>' +
      '<aside class="drawer" role="dialog" aria-modal="true">' +
      '<header class="drawer-head"><div class="drawer-crumb">长期任务</div>' +
      '<button class="icon-btn" data-act="drawer-close" aria-label="关闭">' + V.icon('x', 18) + '</button></header>' +
      '<div class="drawer-title-row"><input class="drawer-title" data-change="lt-field" data-field="title" value="' + V.esc(lt.title) + '" aria-label="任务标题">' +
      ring(pct, lt.color, 64) + '</div>' +
      '<p class="drawer-desc">' + V.esc(lt.description || '') + '</p>' +
      '<div class="drawer-fields">' +
      '<label class="mini-field"><span>状态</span><select data-change="lt-field" data-field="status">' +
      ['active', 'paused', 'done'].map(function (s) { return '<option value="' + s + '"' + (lt.status === s ? ' selected' : '') + '>' + STATUS[s] + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="mini-field"><span>目标日</span><input type="date" data-change="lt-field" data-field="targetDate" value="' + V.esc(lt.targetDate || '') + '"></label>' +
      '<label class="mini-field"><span>进度方式</span><select data-change="lt-field" data-field="progressMode">' +
      '<option value="auto"' + (lt.progressMode === 'auto' ? ' selected' : '') + '>按子任务自动</option>' +
      '<option value="manual"' + (lt.progressMode === 'manual' ? ' selected' : '') + '>手动填写</option></select></label>' +
      (lt.progressMode === 'manual'
        ? '<label class="mini-field wide"><span>手动进度：' + pct + '%</span><input type="range" min="0" max="100" step="5" data-change="lt-field" data-field="manualProgress" value="' + pct + '"></label>'
        : '') +
      '</div>' +
      '<div class="drawer-section"><div class="section-head"><h4>为什么做它</h4></div>' +
      '<textarea class="field-input" data-change="lt-field" data-field="motivation" rows="2" placeholder="写下动机，动摇的时候回来看。">' + V.esc(lt.motivation || '') + '</textarea></div>' +
      '<div class="drawer-section"><div class="section-head"><h4>子任务</h4><span class="muted">' + subs.filter(function (s) { return s.status === 'done'; }).length + ' / ' + subs.length + ' 完成</span></div>' +
      '<div class="sub-list">' + (subRows || '<p class="empty-line">还没有子任务。拆小一点，从第一步开始。</p>') + '</div>' +
      '<div class="sub-add"><input id="sub-add-title" type="text" placeholder="添加子任务…" autocomplete="off">' +
      '<input id="sub-add-weight" type="number" min="1" max="9" value="1" aria-label="权重">' +
      '<input id="sub-add-due" type="date" aria-label="截止日">' +
      '<button class="btn small primary" data-act="sub-add" data-lt="' + V.esc(lt.id) + '">添加</button></div></div>' +
      '<footer class="drawer-foot">' +
      (lt.status !== 'done' ? '<button class="btn ghost" data-act="lt-done" data-id="' + V.esc(lt.id) + '">' + V.icon('check', 15) + ' 标记完成</button>' : '') +
      '<button class="btn ghost danger-text" data-act="lt-del" data-id="' + V.esc(lt.id) + '">' + V.icon('trash', 15) + ' 删除</button>' +
      '<span class="muted drawer-foot-note">子任务完成会自动更新进度</span>' +
      '</footer></aside>';
  }

  /* ---------------- actions ---------------- */
  V.actions['lt-filter'] = function (el) { L.filter = el.getAttribute('data-value'); V.render(); };
  V.actions['lt-open'] = function (el) { V.go('#/long/' + el.getAttribute('data-id')); };
  V.actions['drawer-close'] = function () { V.go('#/long'); };
  V.actions['lt-new'] = function () {
    V.showModal({
      title: '新建长期任务',
      body: '<label class="field"><span class="field-label">名称</span><input class="field-input" id="new-lt-title" placeholder="例如：写完毕业论文" maxlength="40"></label>' +
        '<label class="field"><span class="field-label">目标日（可选）</span><input class="field-input" type="date" id="new-lt-target"></label>' +
        '<label class="field"><span class="field-label">一句话描述（可选）</span><input class="field-input" id="new-lt-desc" placeholder="做到什么程度算完成？"></label>',
      confirmLabel: '创建', onConfirm: function () {
        var title = (document.getElementById('new-lt-title') || {}).value;
        var target = (document.getElementById('new-lt-target') || {}).value;
        var desc = (document.getElementById('new-lt-desc') || {}).value;
        if (!title || !title.trim()) { V.toast('先给它起个名字'); return false; }
        var lt = st.addLongTask({ title: title.trim(), targetDate: target || null, description: desc || '', startDate: st.today() });
        if (lt) { V.render(); V.go('#/long/' + lt.id); V.toast('已创建，拆出第一个子任务吧'); }
      }
    });
  };
  V.actions['lt-field'] = function (el) { /* change handler target */ };
  V.actions['lt-field-change'] = function (el) {
    var lt = st.longById(V.route().lt); if (!lt) return;
    var field = el.getAttribute('data-field');
    var val = el.value;
    if (field === 'manualProgress' || field === 'status' || field === 'progressMode') val = field === 'status' || field === 'progressMode' ? val : Number(val);
    if (field === 'targetDate' && !val) val = null;
    if (field === 'title' && !val.trim()) { V.toast('标题不能为空'); V.render(); return; }
    var patch = {}; patch[field] = val;
    st.updateLongTask(lt.id, patch);
    if (field === 'title') V.render();
    else if (field === 'manualProgress') { /* live */ var p = st.longProgress(lt); var t = document.querySelector('.drawer .ring-text'); if (t) t.textContent = p + '%'; }
    else V.render();
  };
  V.actions['sub-field'] = function () { };
  V.actions['sub-field-change'] = function (el) {
    var id = el.getAttribute('data-id'), field = el.getAttribute('data-field');
    var s = V.d().subTasks.find(function (x) { return x.id === id; }); if (!s) return;
    if (field === 'weight') { s.weight = Math.max(1, Math.min(9, Number(el.value) || 1)); st.save(); }
    if (field === 'dueDate') st.updateSubTask(id, { dueDate: el.value || null });
    V.render();
  };
  V.actions['sub-title'] = function (el) {
    var id = el.getAttribute('data-id');
    var v = el.value.trim();
    if (!v) { V.render(); return; }
    var s = V.d().subTasks.find(function (x) { return x.id === id; });
    if (s) { s.title = v; st.save(); V.render(); }
  };
  V.actions['sub-toggle'] = function (el) {
    st.toggleSubTask(el.getAttribute('data-id'));
    V.render();
    var lt = V.d().longTasks.find(function (x) { return x.id === V.route().lt; });
    if (lt && lt.progressMode === 'auto' && lt.status === 'done') { lt.status = 'active'; st.save(); }
  };
  V.actions['sub-add'] = function () {
    var ltId = V.route().lt; if (!ltId) return;
    var titleEl = document.getElementById('sub-add-title');
    var weightEl = document.getElementById('sub-add-weight');
    var dueEl = document.getElementById('sub-add-due');
    var title = titleEl ? titleEl.value.trim() : '';
    if (!title) { if (titleEl) titleEl.focus(); return; }
    st.addSubTask(ltId, title, { weight: Number(weightEl && weightEl.value) || 1, dueDate: (dueEl && dueEl.value) || null });
    V.ui.focusSel = '#sub-add-title';
    V.render();
    V.toast('子任务已添加');
  };
  V.actions['sub-today'] = function (el) {
    var sid = el.getAttribute('data-id');
    var lt = V.d().longTasks.find(function (x) { return x.id === V.route().lt; });
    if (!lt) return;
    var res = st.addSubtaskToToday(lt.id, sid);
    if (res && res.duplicate) { V.toast('今天已经安排过这个子任务了'); return; }
    V.render();
    V.toast('已加入今天的行动清单', { action: '去今天', onAction: function () { V.go('#/today'); } });
  };
  V.actions['sub-del'] = function (el) {
    var sid = el.getAttribute('data-id');
    var s = V.d().subTasks.find(function (x) { return x.id === sid; }); if (!s) return;
    V.confirmDialog({
      title: '删除子任务？', body: '「' + s.title + '」将被删除。', confirm: '删除', danger: true,
      onConfirm: function () { st.deleteSubTask(sid); V.render(); V.toast('已删除'); }
    });
  };
  V.actions['lt-done'] = function (el) {
    var lt = st.longById(el.getAttribute('data-id')); if (!lt) return;
    var unfinished = st.subsOf(lt.id).filter(function (s) { return s.status !== 'done'; }).length;
    var doIt = function () {
      st.updateLongTask(lt.id, { status: 'done' });
      V.render(); V.toast('长期任务已完成');
    };
    if (unfinished) {
      V.confirmDialog({
        title: '还有子任务没完成', body: '还有 ' + unfinished + ' 项子任务未完成，仍要标记为完成吗？', confirm: '仍然完成',
        onConfirm: doIt
      });
    } else doIt();
  };
  V.actions['lt-del'] = function (el) {
    var lt = st.longById(el.getAttribute('data-id')); if (!lt) return;
    V.confirmDialog({
      title: '删除长期任务？', body: '「' + lt.title + '」及其子任务会被删除，已派生的行动任务会保留。', confirm: '删除', danger: true,
      onConfirm: function () {
        st.deleteLongTask(lt.id); V.go('#/long'); V.render(); V.toast('已删除长期任务');
      }
    });
  };
})();
