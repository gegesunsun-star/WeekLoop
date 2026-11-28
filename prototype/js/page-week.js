/* WeekLoop prototype — 本周 page. */
(function () {
  'use strict';
  var WL = window.WL, V = WL.view, U = WL.util, st = WL.store;

  var W = { addDay: null };
  var BLOCKERS = ['时间', '精力', '外部阻塞', '计划过大'];

  function stars(n) {
    var out = '';
    for (var i = 1; i <= 5; i++) out += '<span class="star' + (i <= n ? ' on' : '') + '">' + V.icon('star', 15) + '</span>';
    return out;
  }

  V.pages.week = function (route) {
    var wk = route.wk || st.currentWeek();
    var cur = st.currentWeek();
    var m = st.weekMetrics(wk);
    var w = st.week(wk);
    var days = U.weekDays(wk);
    var today = st.today();
    var list = st.tasksInWeek(wk);
    var isPast = wk < cur;
    var sealed = !!(w && w.sealed && wk < cur);
    var maxDay = Math.max(1, Math.max.apply(null, m.perDay.map(function (x) { return x.planned; })));

    var tiles =
      tile('完成率', m.rate == null ? '—' : m.rate + '%', m.done + ' / ' + m.total + ' 项', 'accent') +
      tile('逾期', m.overdue, m.overdue ? '需要重新安排' : '没有欠账') +
      tile('节律达成', m.routineRate == null ? '—' : m.routineRate + '%', m.routineDone + ' / ' + Math.max(m.routineExpected - m.routineSkipped, 0) + ' 应做') +
      tile('专注时长', m.focusMinutes >= 60 ? (Math.floor(m.focusMinutes / 60) + 'h' + (m.focusMinutes % 60 ? String(m.focusMinutes % 60).padStart(2, '0') : '')) : (m.focusMinutes + 'm'), m.focusCount + ' 个番茄') +
      tile('连续复盘', m.reviewStreak + ' 周', '别断') +
      tile('本周推进', m.advanced + ' 个', '长期任务有进展');

    var cols = days.map(function (d, i) {
      var dayTasks = list.filter(function (t) { return t.plannedDate === d; });
      var doneCount = dayTasks.filter(function (t) { return t.status === 'done'; }).length;
      var isToday = d === today;
      var cls = 'day-col' + (isToday ? ' is-today' : '') + (d < today ? ' is-past' : '');
      var rows = dayTasks.map(function (t) { return V.taskRow(t, { compact: true, readonly: isPast || sealed, past: isPast }); }).join('');
      var composer = '';
      if (W.addDay === d && !isPast) {
        composer = '<div class="col-composer"><input id="week-add-input" type="text" placeholder="加一件…" autocomplete="off">' +
          '<div class="col-composer-hint">Enter 添加 · Esc 关闭</div></div>';
      }
      return '<div class="' + cls + '" id="col-' + d + '">' +
        '<header class="col-head"><div><span class="col-dow">' + U.weekdayCN(d) + '</span><span class="col-date">' + U.fmtMD(d) + '</span></div>' +
        '<span class="col-count">' + doneCount + '/' + dayTasks.length + '</span></header>' +
        '<div class="col-tasks">' + (rows || '<p class="col-empty">' + (d > today ? '还没有安排' : '没有任务') + '</p>') + '</div>' +
        composer +
        (!isPast && W.addDay !== d ? '<button class="col-add" data-act="week-add-open" data-date="' + d + '">' + V.icon('plus', 14) + ' 添加</button>' : '') +
        '</div>';
    }).join('');

    var planCard = '<section class="card plan-card">' +
      '<div class="card-head"><h2>本周计划</h2>' +
      '<span class="locked">' + V.icon('lock', 13) + ' 只读</span></div>' +
      (w ? '<p class="source">' + (w.planSourceWeek ? '来自 第 ' + U.weekNumber(w.planSourceWeek) + ' 周的「下周计划」' : '本周没有上游计划') +
        ' · 周一 00:00 锁定</p>' +
        (w.planText ? '<ol class="plan-list">' + String(w.planText).split(/\n+/).filter(Boolean).map(function (line) {
          return '<li>' + V.esc(line.replace(/^[-*]\s*/, '').replace(/^\d+[.、)]\s*/, '')) + '</li>';
        }).join('') + '</ol>' : '<div class="empty-box small">上一周没有填写「下周计划」，所以这一周是空的。</div>')
        : '<div class="empty-box small">本周记录尚未生成。周一第一次打开应用时会自动生成。</div>') +
      '<p class="footnote">这一页不可修改——想调整就去上周的复盘里改「下周计划」，或在本周行动清单里直接加任务。</p>' +
      '</section>';

    var reviewCard;
    if (!w) {
      reviewCard = '<section class="card review-card"><div class="card-head"><h2>本周复盘</h2></div>' +
        '<div class="empty-box small">本周还没有记录。</div></section>';
    } else if (w.reviewStatus === 'done') {
      var r = w.review || {};
      reviewCard = '<section class="card review-card done">' +
        '<div class="card-head"><h2>本周复盘</h2><span class="done-chip">已复盘 · ' + V.esc(V.fmtTime(r.reviewedAt) || '—') + '</span></div>' +
        '<div class="review-done">' +
        '<div class="rd-item"><span class="rd-q">做成了什么</span><p>' + V.esc(r.q1) + '</p></div>' +
        (r.q2 ? '<div class="rd-item"><span class="rd-q">卡在哪里</span><p>' + V.esc(r.q2) + '</p>' +
          ((r.blockers || []).length ? '<div class="blocker-tags">' + r.blockers.map(function (b) { return '<span class="blocker">' + V.esc(b) + '</span>'; }).join('') + '</div>' : '') + '</div>' : '') +
        (r.q3 ? '<div class="rd-item"><span class="rd-q">学到了什么</span><p>' + V.esc(r.q3) + '</p></div>' : '') +
        (r.q4 ? '<div class="rd-item"><span class="rd-q">下周要改的一件事</span><p>' + V.esc(r.q4) + '</p></div>' : '') +
        '</div>' +
        '<div class="review-foot"><div class="rating-line"><span class="muted">本周自评</span>' + stars(r.rating || 0) + '</div>' +
        '<button class="btn ghost" data-act="review-reopen">重新打开</button></div>' +
        '</section>';
    } else {
      var rv = (w.review) || {};
      var blockers = (rv.blockers || []);
      reviewCard = '<section class="card review-card">' +
        '<div class="card-head"><h2>本周复盘</h2><span class="draft-chip" id="review-status">草稿 · 自动保存</span></div>' +
        '<label class="field"><span class="field-label">做成了什么？<em>必填</em></span>' +
        '<textarea class="field-input" id="rv-q1" rows="2" placeholder="用结果说话，列 1–3 件。">' + V.esc(rv.q1 || '') + '</textarea></label>' +
        '<label class="field"><span class="field-label">卡在哪里？</span>' +
        '<textarea class="field-input" id="rv-q2" rows="2" placeholder="是时间、精力，还是计划本身太大？">' + V.esc(rv.q2 || '') + '</textarea></label>' +
        '<div class="blocker-row">' + BLOCKERS.map(function (b) {
          return '<button class="blocker' + (blockers.indexOf(b) >= 0 ? ' on' : '') + '" data-act="blocker" data-value="' + V.esc(b) + '">' + V.esc(b) + '</button>';
        }).join('') + '</div>' +
        '<label class="field"><span class="field-label">学到了什么？</span>' +
        '<textarea class="field-input" id="rv-q3" rows="2" placeholder="哪条经验值得带到下周？">' + V.esc(rv.q3 || '') + '</textarea></label>' +
        '<label class="field"><span class="field-label">下周要改的一件事？<em>必填</em></span>' +
        '<textarea class="field-input" id="rv-q4" rows="2" placeholder="具体到动作，别写「更努力」。">' + V.esc(rv.q4 || '') + '</textarea></label>' +
        '<div class="review-foot">' +
        '<div class="rating-pick"><span class="muted">给这周打个分</span><div class="star-row">' +
        [1, 2, 3, 4, 5].map(function (n) { return '<button class="star' + (n <= (rv.rating || 0) ? ' on' : '') + '" data-act="rate" data-value="' + n + '" aria-label="' + n + ' 星">' + V.icon('star', 16) + '</button>'; }).join('') +
        '</div></div>' +
        '<button class="btn primary" data-act="review-complete">完成复盘</button>' +
        '</div></section>';
    }

    var nextPlan;
    if (!w) {
      nextPlan = '';
    } else if (sealed) {
      nextPlan = '<section class="card next-card sealed"><div class="card-head"><h2>下周计划</h2>' +
        '<span class="locked">' + V.icon('lock', 13) + ' 已封存</span></div>' +
        '<div class="sealed-text">' + (w.nextPlanText ? String(w.nextPlanText).split(/\n+/).map(function (l) { return '<p>' + V.esc(l) + '</p>'; }).join('') : '<p class="muted">这一周没有留下下周计划。</p>') + '</div>' +
        '<p class="footnote">周记录已封存，下周计划不可再改。</p></section>';
    } else {
      var np = w.nextPlanText || '';
      var npLines = String(np).split(/\n/).filter(Boolean).length;
      nextPlan = '<section class="card next-card"><div class="card-head"><h2>下周计划</h2>' +
        '<span class="muted">下周一会自动成为「本周计划」</span></div>' +
        '<textarea class="field-input next-input" id="next-plan" rows="4" placeholder="最多 5 行，建议 3 条。写可验收的结果，不写愿望。&#10;例如：完成原型三个页面的交互&#10;每周三次运动，至少一次户外">' + V.esc(np) + '</textarea>' +
        '<div class="next-foot"><span class="counter" id="np-count">' + npLines + ' / 5 行</span>' +
        '<div class="next-actions"><button class="link-btn" data-act="plan-refill">用本周未完成填充</button>' +
        '<span class="muted">最多 5 行</span></div></div></section>';
    }

    return '<div class="week-head">' +
      '<div class="week-nav"><button class="icon-btn round" data-act="week-prev" aria-label="上一周">' + V.icon('chevronLeft', 18) + '</button>' +
      '<div class="week-title"><h1>第 ' + U.weekNumber(wk) + ' 周</h1><p>' + U.weekYear(wk) + ' 年 · ' + U.fmtRangeCN(wk) + '</p></div>' +
      '<button class="icon-btn round" data-act="week-next" aria-label="下一周">' + V.icon('chevronRight', 18) + '</button></div>' +
      '<div class="week-tools">' +
      (w && w.reviewStatus === 'done' ? '<span class="badge done">已复盘</span>' : '<span class="badge">' + (m.isCurrent ? '本周' : m.isPast ? '历史' : '未来') + '</span>') +
      (wk !== cur ? '<button class="btn ghost small" data-act="week-current">回到本周</button>' : '') +
      '</div></div>' +

      '<section class="card deck"><div class="deck-grid">' + tiles + '</div>' +
      '<div class="chart-wrap"><div class="chart-head"><span class="chart-title">本周节奏</span>' +
      '<span class="chart-legend"><i></i>安排<b></b>完成</span></div>' +
      '<div class="chart">' + m.perDay.map(function (x) {
        var trackH = x.planned ? Math.max(10, Math.round((x.planned / maxDay) * 46)) : 3;
        var fillH = x.planned ? Math.round((x.count / x.planned) * 100) : 0;
        return '<button class="bar-col" data-act="day-jump" data-date="' + x.key + '" title="' + U.fmtMDCN(x.key) + ' · 安排 ' + x.planned + ' 项，完成 ' + x.count + ' 项">' +
          '<span class="bar-n">' + (x.planned ? x.count + '/' + x.planned : '—') + '</span>' +
          '<span class="bar-track" style="height:' + trackH + 'px">' +
          '<span class="bar-fill' + (x.count ? '' : ' empty') + '" style="height:' + fillH + '%"></span></span>' +
          '<span class="bar-label">' + U.weekdayShort(x.key) + '</span></button>';
      }).join('') + '</div></div></section>' +

      '<section class="week-board"><div class="week-scroll-hint">' + V.icon('arrowRight', 12) + ' 横向滑动查看周日</div><div class="week-cols">' + cols + '</div></section>' +

      '<div class="sediment">' + planCard + reviewCard + '</div>' + nextPlan;
  };

  function tile(label, value, sub, cls) {
    return '<div class="tile ' + (cls || '') + '"><span class="tile-label">' + label + '</span>' +
      '<span class="tile-value">' + value + '</span><span class="tile-sub">' + sub + '</span></div>';
  }

  /* ---------------- after ---------------- */
  V.pages.week.after = function (route) {
    var wk = route.wk || st.currentWeek();
    var w = st.week(wk);

    var add = document.getElementById('week-add-input');
    if (add) {
      add.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          var v = add.value.trim();
          if (v) {
            st.addTask({ title: v, plannedDate: W.addDay });
            add.value = '';
            V.ui.focusSel = '#week-add-input';
            V.render();
          }
        } else if (e.key === 'Escape') {
          W.addDay = null; V.render();
        }
      });
    }

    if (!w || w.reviewStatus === 'done') return;

    ['q1', 'q2', 'q3', 'q4'].forEach(function (f) {
      var el = document.getElementById('rv-' + f);
      if (!el) return;
      var save = U.debounce(function () {
        st.saveReview(wk, (function () { var o = {}; o[f] = el.value; return o; })());
        var s = document.getElementById('review-status');
        if (s) s.textContent = '草稿 · 已自动保存 ' + V.fmtTime(new Date().toISOString());
      }, 400);
      el.addEventListener('input', save);
      el.addEventListener('blur', function () { st.saveReview(wk, (function () { var o = {}; o[f] = el.value; return o; })()); });
    });

    var np = document.getElementById('next-plan');
    if (np) {
      var saveNP = U.debounce(function () { st.saveNextPlan(wk, np.value); }, 400);
      np.addEventListener('input', function () {
        saveNP();
        var n = np.value.split(/\n/).filter(function (l) { return l.trim(); }).length;
        var c = document.getElementById('np-count');
        if (c) { c.textContent = n + ' / 5 行'; c.classList.toggle('over', n > 5); }
      });
      np.addEventListener('blur', function () {
        var lines = np.value.split(/\n/).filter(function (l) { return l.trim(); });
        if (lines.length > 5) {
          np.value = lines.slice(0, 5).join('\n');
          st.saveNextPlan(wk, np.value);
          document.getElementById('np-count').textContent = '5 / 5 行';
          V.toast('最多 5 行，已保留前 5 行');
        }
      });
    }
  };

  /* ---------------- actions ---------------- */
  V.actions['week-prev'] = function () {
    var wk = V.route().wk || st.currentWeek();
    V.go('#/week/' + U.weekKeyAdd(wk, -1));
  };
  V.actions['week-next'] = function () {
    var wk = V.route().wk || st.currentWeek();
    V.go('#/week/' + U.weekKeyAdd(wk, 1));
  };
  V.actions['week-current'] = function () { V.go('#/week/' + st.currentWeek()); };
  V.actions['day-jump'] = function (el) {
    var col = document.getElementById('col-' + el.getAttribute('data-date'));
    if (col) col.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  };
  V.actions['week-add-open'] = function (el) {
    W.addDay = el.getAttribute('data-date');
    V.ui.focusSel = '#week-add-input';
    V.render();
  };
  V.actions['blocker'] = function (el) {
    var wk = V.route().wk || st.currentWeek();
    var w = st.week(wk); if (!w) return;
    var b = el.getAttribute('data-value');
    var list = (w.review && w.review.blockers) ? w.review.blockers.slice() : [];
    var i = list.indexOf(b);
    if (i >= 0) list.splice(i, 1); else list.push(b);
    st.saveReview(wk, { blockers: list });
    V.render();
  };
  V.actions['rate'] = function (el) {
    var wk = V.route().wk || st.currentWeek();
    st.saveReview(wk, { rating: Number(el.getAttribute('data-value')) });
    V.render();
  };
  V.actions['review-complete'] = function () {
    var wk = V.route().wk || st.currentWeek();
    var res = st.completeReview(wk);
    if (!res.ok) {
      V.toast(res.reason === 'q1' ? '先写「做成了什么」' : '先写「下周要改的一件事」');
      var f = document.getElementById(res.reason === 'q1' ? 'rv-q1' : 'rv-q4');
      if (f) f.focus();
      return;
    }
    V.render();
    V.toast('本周复盘完成');
  };
  V.actions['review-reopen'] = function () {
    var wk = V.route().wk || st.currentWeek();
    st.reopenReview(wk);
    V.render();
    V.toast('已重新打开，可以继续修改');
  };
  V.actions['plan-refill'] = function () {
    var wk = V.route().wk || st.currentWeek();
    var w = st.week(wk); if (!w) return;
    var existing = String(w.nextPlanText || '').split(/\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var undone = st.tasksInWeek(wk).filter(function (t) { return t.status !== 'done'; }).map(function (t) { return t.title; });
    var merged = existing.slice();
    undone.forEach(function (title) {
      if (merged.length >= 5) return;
      if (merged.indexOf(title) < 0) merged.push(title);
    });
    st.saveNextPlan(wk, merged.join('\n'));
    V.render();
    V.toast(merged.length ? '已填入 ' + merged.length + ' 行' : '本周没有未完成的任务');
  };
})();
