/* WeekLoop prototype — local natural-language task parser (PRD §7.1). No DOM. */
(function (global) {
  'use strict';
  var WL = (global.WL = global.WL || {});
  var U = WL.util;
  var WD = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };

  function parseInput(raw, ctx) {
    ctx = ctx || {};
    var today = ctx.today || U.realTodayKey();
    var longTasks = (ctx.longTasks || []).filter(function (t) { return t.status !== 'archived'; });
    var rest = ' ' + String(raw || '') + ' ';
    var tokens = [];
    var out = {
      title: '', date: null, dateConflict: false, priority: 0, tags: [],
      estimateMin: 0, longTaskId: null, longTaskTitle: null, inbox: false, tokens: tokens
    };

    function addToken(type, rawText, value) {
      tokens.push({ type: type, raw: String(rawText).trim(), value: value || '' });
    }
    function take(re, onMatch) {
      var m = re.exec(rest);
      if (!m) return false;
      var matched = m[0];
      rest = rest.replace(matched, ' ');
      onMatch(m);
      return true;
    }
    function setDate(key, raw) {
      if (out.date && out.date !== key) out.dateConflict = true;
      out.date = key;
      addToken('date', raw, U.fmtMD(key) + ' ' + U.weekdayShort(key));
    }

    // 1. /inbox
    take(/(?:^|\s)\/inbox(?=\s|$)/i, function (m) {
      out.inbox = true;
      addToken('inbox', m[0], '收集箱');
    });

    // 2. @long-task (fuzzy)
    take(/(?:^|\s)@([^\s@，,。;；]+)/, function (m) {
      var term = m[1];
      var found = null;
      for (var i = 0; i < longTasks.length; i++) {
        var t = longTasks[i];
        if (t.title.indexOf(term) >= 0 || term.indexOf(t.title) >= 0) { found = t; break; }
      }
      if (found) {
        out.longTaskId = found.id;
        out.longTaskTitle = found.title;
        addToken('long', '@' + term, found.title);
      } else {
        addToken('long-unknown', '@' + term, '未匹配');
      }
    });

    // 3. priority
    take(/(?:^|\s)!([1-3])(?=\s|$|[^\x00-\x7F])/, function (m) {
      out.priority = Number(m[1]);
      addToken('priority', '!' + m[1], 'P' + m[1]);
    });

    // 4. tags (all occurrences)
    var tagRe = /(?:^|\s)#([^\s#，,。;；]+)/;
    var guard = 0;
    while (guard++ < 8 && tagRe.test(rest)) {
      take(tagRe, function (m) {
        out.tags.push(m[1]);
        addToken('tag', '#' + m[1], '#' + m[1]);
      });
    }

    // 5. estimate
    take(/(?:^|\s)~(\d+(?:\.\d+)?)(h|m)(?=\s|$)/i, function (m) {
      var n = parseFloat(m[1]);
      out.estimateMin = Math.round(m[2].toLowerCase() === 'h' ? n * 60 : n);
      addToken('estimate', m[0], '~' + out.estimateMin + 'm');
    });

    // 6. dates — most specific first
    var iso = /(?:^|\s)(\d{4})-(\d{1,2})-(\d{1,2})(?=\s|$)/;
    take(iso, function (m) { setDate(m[1] + '-' + U.pad(m[2]) + '-' + U.pad(m[3]), m[0]); });

    take(/(?:^|\s)下下周([一二三四五六日天])/, function (m) {
      var d = U.keyAdd(U.weekStartKey(today), 14 + WD[m[1]] - 1);
      setDate(d, m[0]);
    });
    take(/(?:^|\s)下周([一二三四五六日天])/, function (m) {
      var d = U.keyAdd(U.weekStartKey(today), 7 + WD[m[1]] - 1);
      setDate(d, m[0]);
    });
    take(/(?:^|\s)(?:本周|这周)([一二三四五六日天])/, function (m) {
      setDate(U.keyAdd(U.weekStartKey(today), WD[m[1]] - 1), m[0]);
    });
    take(/(?:^|\s)(?:周|星期|礼拜)([一二三四五六日天])/, function (m) {
      var d = U.keyAdd(U.weekStartKey(today), WD[m[1]] - 1);
      if (d < today) d = U.keyAdd(d, 7);
      setDate(d, m[0]);
    });

    take(/(?:^|\s)大后天/, function (m) { setDate(U.keyAdd(today, 3), m[0]); });
    take(/(?:^|\s)后天/, function (m) { setDate(U.keyAdd(today, 2), m[0]); });
    take(/(?:^|\s)(?:明天|明日)/, function (m) { setDate(U.keyAdd(today, 1), m[0]); });
    take(/(?:^|\s)(?:今天|今日)/, function (m) { setDate(today, m[0]); });

    take(/(?:^|\s)(\d+)天后/, function (m) { setDate(U.keyAdd(today, Number(m[1])), m[0]); });
    take(/(?:^|\s)(\d+)周后/, function (m) { setDate(U.keyAdd(today, Number(m[1]) * 7), m[0]); });

    take(/(?:^|\s)(\d{1,2})月(\d{1,2})[日号]?/, function (m) {
      var y = Number(today.slice(0, 4));
      var key = y + '-' + U.pad(m[1]) + '-' + U.pad(m[2]);
      if (!U.isKey(key)) return;
      if (key < today) key = (y + 1) + '-' + U.pad(m[1]) + '-' + U.pad(m[2]);
      setDate(key, m[0]);
    });

    take(/(?:^|\s)(\d{1,2})[\/-](\d{1,2})(?=\s|$)/, function (m) {
      var y = Number(today.slice(0, 4));
      var key = y + '-' + U.pad(m[1]) + '-' + U.pad(m[2]);
      if (!U.isKey(key)) return;
      if (key < today) key = (y + 1) + '-' + U.pad(m[1]) + '-' + U.pad(m[2]);
      setDate(key, m[0]);
    });

    if (out.inbox) out.date = null;
    out.title = rest.replace(/\s+/g, ' ').trim();
    return out;
  }

  WL.parse = { parseInput: parseInput };
})(typeof window !== 'undefined' ? window : globalThis);
