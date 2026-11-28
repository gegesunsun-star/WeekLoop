/* WeekLoop prototype — 设置 page. */
(function () {
  'use strict';
  var WL = window.WL, V = WL.view, U = WL.util, st = WL.store;
  var BK_KEY = 'weekloop.prototype.backups.v1';

  function backups() {
    try { return JSON.parse(localStorage.getItem(BK_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveBackups(list) {
    try { localStorage.setItem(BK_KEY, JSON.stringify(list.slice(0, 5))); } catch (e) { }
  }
  function fmtAt(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function userName() { return V.d().settings.userName || '你'; }

  V.pages.settings = function () {
    var d = V.d(), s = d.settings;
    var bytes = new Blob([JSON.stringify(d)]).size;
    var bks = backups();
    var theme = s.theme || 'auto';

    return '<header class="page-head"><div><p class="eyebrow">PREFERENCES</p><h1>设置</h1>' +
      '<p class="sub">所有数据只存在这台设备的浏览器里。没有账号，没有服务器。</p></div></header>' +

      '<section class="card settings-card">' +
      '<div class="card-head"><h2>数据与备份</h2><span class="muted">' + (bytes / 1024).toFixed(1) + ' KB · 本地存储</span></div>' +
      '<p class="card-sub">导出是纯文本 JSON，换设备时导入即可；Markdown / CSV 适合归档或给别人看。</p>' +
      '<div class="btn-row">' +
      '<button class="btn" data-act="export-json">' + V.icon('download', 15) + ' 导出 JSON</button>' +
      '<button class="btn" data-act="export-md">导出 Markdown</button>' +
      '<button class="btn" data-act="export-csv">导出 CSV</button>' +
      '<button class="btn" data-act="import-pick">' + V.icon('upload', 15) + ' 导入</button>' +
      '<input type="file" id="import-file" accept="application/json,.json" hidden data-change="import-file">' +
      '</div>' +
      '<div class="settings-sub"><h4>本地备份</h4><span class="muted">最多保留 5 份</span></div>' +
      '<div class="backup-list">' + (bks.length ? bks.map(function (b) {
        return '<div class="backup-row"><span class="backup-time">' + fmtAt(b.at) + '</span>' +
          '<span class="muted">' + (b.json ? Math.round(b.json.length / 1024) + ' KB' : '') + '</span>' +
          '<button class="link-btn" data-act="backup-restore" data-id="' + V.esc(b.id) + '">恢复</button>' +
          '<button class="link-btn muted" data-act="backup-del" data-id="' + V.esc(b.id) + '">删除</button></div>';
      }).join('') : '<p class="empty-line">还没有备份。大改之前点一下「立即备份」。</p>') + '</div>' +
      '<div class="btn-row"><button class="btn ghost" data-act="backup-create">立即备份</button>' +
      '<button class="btn ghost danger-text" data-act="data-reset">清空并重置数据</button></div>' +
      '</section>' +

      '<section class="card settings-card">' +
      '<div class="card-head"><h2>同步</h2><span class="p1-chip">P1 · 规划中</span></div>' +
      '<p class="card-sub">MVP 用「导出 / 导入」在这台设备和另一台之间搬运；页面内没有网络请求。</p>' +
      '<div class="sync-row"><div class="sync-ico">' + V.icon('layers', 20) + '</div>' +
      '<div class="sync-main"><strong>局域网同步</strong><span class="muted">两台设备在同一 Wi-Fi 下点对点同步，端到端加密。</span></div>' +
      '<button class="btn ghost" disabled>未开启</button></div>' +
      '<div class="sync-row"><div class="sync-ico">' + V.icon('lock', 20) + '</div>' +
      '<div class="sync-main"><strong>自建服务端</strong><span class="muted">P2：可选的单用户同步端点，仍可离线使用。</span></div>' +
      '<span class="muted">P2</span></div>' +
      '</section>' +

      '<section class="card settings-card">' +
      '<div class="card-head"><h2>外观</h2></div>' +
      '<div class="setting-line"><span class="setting-label">主题</span>' +
      '<div class="segmented">' + [['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']].map(function (x) {
        return '<button class="' + (theme === x[0] ? 'on' : '') + '" data-act="set-theme" data-value="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="setting-line"><span class="setting-label">字号</span>' +
      '<div class="segmented">' + [['sm', '紧凑'], ['md', '标准'], ['lg', '宽松']].map(function (x) {
        return '<button class="' + ((s.font || 'md') === x[0] ? 'on' : '') + '" data-act="set-font" data-value="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="setting-line"><span class="setting-label">减弱动效</span>' +
      '<button class="switch' + (s.motion === false ? ' on' : '') + '" data-act="toggle-motion" role="switch" aria-checked="' + (s.motion === false) + '"><i></i></button></div>' +
      '</section>' +

      '<section class="card settings-card">' +
      '<div class="card-head"><h2>专注</h2><span class="muted">番茄钟</span></div>' +
      '<div class="setting-line"><span class="setting-label">默认时长</span>' +
      '<div class="segmented">' + [[15, '15 分钟'], [25, '25 分钟'], [45, '45 分钟']].map(function (x) {
        return '<button class="' + ((s.focusDefaultMin || 25) === x[0] ? 'on' : '') + '" data-act="set-focus-default" data-value="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="setting-line"><span class="setting-label">结束提示音</span>' +
      '<button class="switch' + (s.focusSound !== false ? ' on' : '') + '" data-act="toggle-focus-sound" role="switch" aria-checked="' + (s.focusSound !== false) + '"><i></i></button></div>' +
      '<p class="footnote">从聚焦卡片或任务行开始；中途放弃不计入统计。刷新页面会结束进行中的番茄（P0 限制）。</p>' +
      '</section>' +

      '<section class="card settings-card">' +
      '<div class="card-head"><h2>周与节律</h2></div>' +
      '<div class="setting-line"><span class="setting-label">一周从哪天开始</span>' +
      '<button class="select-like" disabled>周一</button></div>' +
      '<div class="setting-line"><span class="setting-label">每天首次打开时</span>' +
      '<span class="muted">自动检查是否进入新的一周，并生成周计划</span></div>' +
      '<div class="setting-line"><span class="setting-label">显示昵称</span>' +
      '<input class="inline-input" id="user-name" value="' + V.esc(userName()) + '" data-change="user-name" maxlength="12"></div>' +
      '<p class="footnote">周起始日固定为周一，与 ISO 周一致；暂不提供切换。</p>' +
      '</section>' +

      '<section class="card settings-card">' +
      '<div class="card-head"><h2>今日聚焦提示语</h2><span class="muted">一行一条，留空使用内置</span></div>' +
      '<textarea class="field-input" id="prompts-input" rows="4" placeholder="例如：&#10;今天最重要的一件事是？&#10;如果只有 20 分钟，先做什么？">' + V.esc((s.prompts || []).join('\n')) + '</textarea>' +
      '<div class="btn-row"><button class="btn" data-act="prompts-save">保存</button>' +
      '<button class="btn ghost" data-act="prompts-reset">恢复默认</button></div>' +
      '</section>' +

      '<section class="card settings-card">' +
      '<div class="card-head"><h2>快捷键</h2><button class="link-btn" data-act="help">全部快捷键</button></div>' +
      '<div class="shortcut-grid">' +
      [['N / /', '快速添加'], ['Enter', '保存并继续'], ['G T', '今天'], ['G W', '本周'], ['G L', '长期任务'], ['G S', '设置']].map(function (x) {
        return '<div class="sc-row"><kbd>' + x[0] + '</kbd><span>' + x[1] + '</span></div>';
      }).join('') + '</div>' +
      '</section>' +

      '<section class="card settings-card about-card">' +
      '<div class="card-head"><h2>关于</h2><span class="muted">原型 v1.3</span></div>' +
      '<p class="card-sub">WeekLoop 是一个本地优先的周计划工具。它不联网、不统计、不上传。所有任务、复盘与设置都保存在浏览器的 IndexedDB / localStorage 中，清理浏览器数据会一并删除。</p>' +
      '<div class="about-grid">' +
      '<div><span class="muted">数据位置</span><strong>本机浏览器</strong></div>' +
      '<div><span class="muted">网络请求</span><strong>0 个</strong></div>' +
      '<div><span class="muted">账号</span><strong>无</strong></div>' +
      '<div><span class="muted">同步</span><strong>手动导入 / 导出</strong></div>' +
      '</div>' +
      '<p class="footnote">威胁模型：能物理接触这台设备的人可以读取数据；请用系统锁屏和磁盘加密保护。若启用同步（P1），数据在离开设备前完成端到端加密。</p>' +
      '</section>';
  };

  /* ---------------- actions ---------------- */
  function exportName(ext) {
    var t = st.today().replace(/-/g, '');
    return 'weekloop-' + t + '.' + ext;
  }

  V.actions['export-json'] = function () {
    V.download(exportName('json'), JSON.stringify(st.exportJSON(), null, 2), 'application/json');
    V.toast('已导出 JSON');
  };

  V.actions['export-md'] = function () {
    var d = V.d();
    var lines = ['# WeekLoop 导出', '', '导出时间：' + new Date().toLocaleString('zh-CN'), '', '## 长期任务', ''];
    d.longTasks.filter(function (x) { return !x.deletedAt; }).forEach(function (lt) {
      lines.push('### ' + lt.title + '（' + st.longProgress(lt) + '%）');
      if (lt.description) lines.push(lt.description);
      if (lt.targetDate) lines.push('目标日：' + lt.targetDate);
      lines.push('');
      st.subsOf(lt.id).forEach(function (s) {
        lines.push('- [' + (s.status === 'done' ? 'x' : ' ') + '] ' + s.title + (s.dueDate ? '（截止 ' + s.dueDate + '）' : ''));
      });
      lines.push('');
    });
    lines.push('## 周记录', '');
    Object.keys(d.weeks).sort().reverse().forEach(function (k) {
      var w = d.weeks[k];
      lines.push('### ' + k + '（' + w.reviewStatus + '）', '');
      if (w.planText) lines.push('**本周计划**', '', w.planText, '');
      if (w.review) {
        ['q1', 'q2', 'q3', 'q4'].forEach(function (q, i) {
          if (w.review[q]) lines.push(['**做成了什么**', '**卡在哪里**', '**学到了什么**', '**下周要改的一件事**'][i] + '：' + w.review[q]);
        });
        if ((w.review.blockers || []).length) lines.push('阻塞：' + w.review.blockers.join('、'));
        if (w.review.rating) lines.push('自评：' + w.review.rating + '/5');
        lines.push('');
      }
      if (w.nextPlanText) lines.push('**下周计划**', '', w.nextPlanText, '');
    });
    V.download(exportName('md'), lines.join('\n'), 'text/markdown;charset=utf-8');
    V.toast('已导出 Markdown');
  };

  V.actions['export-csv'] = function () {
    var d = V.d();
    function cell(v) {
      var s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var rows = [['title', 'status', 'plannedDate', 'priority', 'tags', 'estimateMin', 'completedAt', 'longTask']];
    d.tasks.filter(function (t) { return !t.deletedAt; }).forEach(function (t) {
      var lt = t.longTaskId ? st.longById(t.longTaskId) : null;
      rows.push([t.title, t.status, t.plannedDate || '', t.priority || 0, (t.tags || []).join('|'), t.estimateMin || 0, t.completedAt || '', lt ? lt.title : '']);
    });
    var csv = '\ufeff' + rows.map(function (r) { return r.map(cell).join(','); }).join('\n');
    V.download(exportName('csv'), csv, 'text/csv;charset=utf-8');
    V.toast('已导出 CSV');
  };

  V.actions['import-pick'] = function () { var f = document.getElementById('import-file'); if (f) f.click(); };
  V.actions['import-file'] = function (input) {
    var file = input.files && input.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var obj;
      try { obj = JSON.parse(String(reader.result)); } catch (e) { V.toast('这个文件不是有效的 JSON'); return; }
      V.confirmDialog({
        title: '导入会覆盖当前数据', confirm: '覆盖并导入', danger: true,
        body: '导入后，当前设备上的任务与周记录会被文件里的内容替换。建议先「立即备份」。',
        onConfirm: function () {
          var res = st.importJSON(obj);
          if (res.ok) { V.render(); V.toast('已导入 ' + res.counts.tasks + ' 项任务、' + res.counts.weeks + ' 周记录'); }
          else V.toast('导入失败：文件格式不对');
        }
      });
    };
    reader.readAsText(file);
    input.value = '';
  };

  V.actions['backup-create'] = function () {
    var list = backups();
    list.unshift({ id: U.uid('bk'), at: new Date().toISOString(), json: JSON.stringify(st.exportJSON()) });
    saveBackups(list);
    V.render(); V.toast('已创建本地备份');
  };
  V.actions['backup-restore'] = function (el) {
    var b = backups().find(function (x) { return x.id === el.getAttribute('data-id'); });
    if (!b) return;
    V.confirmDialog({
      title: '恢复这份备份？', confirm: '恢复', danger: true,
      body: '当前数据会被 ' + fmtAt(b.at) + ' 的备份覆盖。',
      onConfirm: function () {
        var res = st.importJSON(JSON.parse(b.json));
        if (res.ok) { V.render(); V.toast('已恢复备份'); } else V.toast('恢复失败');
      }
    });
  };
  V.actions['backup-del'] = function (el) {
    var id = el.getAttribute('data-id');
    saveBackups(backups().filter(function (x) { return x.id !== id; }));
    V.render(); V.toast('已删除备份');
  };
  V.actions['data-reset'] = function () {
    V.confirmDialog({
      title: '清空所有数据？', confirm: '清空并重置', danger: true,
      body: '任务、周记录、长期任务与设置都会回到示例初始状态，不可撤销。',
      onConfirm: function () {
        st.reset(); V.render(); V.toast('已重置为示例数据');
      }
    });
  };

  V.actions['set-theme'] = function (el) {
    st.S.data.settings.theme = el.getAttribute('data-value');
    st.save(); V.applyAppearance(); V.render();
  };
  V.actions['set-focus-default'] = function (el) {
    st.S.data.settings.focusDefaultMin = Number(el.getAttribute('data-value')) || 25;
    st.save(); V.render(); V.toast('默认专注时长：' + st.S.data.settings.focusDefaultMin + ' 分钟');
  };
  V.actions['toggle-focus-sound'] = function () {
    var s = st.S.data.settings;
    s.focusSound = s.focusSound === false;
    st.save(); V.render();
    V.toast(s.focusSound === false ? '结束提示音已关闭' : '结束提示音已开启');
  };
  V.actions['set-font'] = function (el) {
    st.S.data.settings.font = el.getAttribute('data-value');
    st.save(); V.applyAppearance(); V.render();
  };
  V.actions['toggle-motion'] = function () {
    st.S.data.settings.motion = st.S.data.settings.motion === false;
    st.save(); V.applyAppearance(); V.render();
  };
  V.actions['user-name'] = function (el) {
    var v = el.value.trim();
    if (v) { st.S.data.settings.userName = v; st.save(); }
  };
  V.actions['prompts-save'] = function () {
    var el = document.getElementById('prompts-input');
    var list = U.textTokens(el ? el.value : '').slice(0, 20);
    st.S.data.settings.prompts = list;
    st.save(); V.render();
    V.toast(list.length ? '已保存 ' + list.length + ' 条提示语' : '已清空，使用内置提示语');
  };
  V.actions['prompts-reset'] = function () {
    st.S.data.settings.prompts = [];
    st.save(); V.render(); V.toast('已恢复内置提示语');
  };
})();
