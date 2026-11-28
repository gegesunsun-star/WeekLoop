/* WeekLoop prototype — date & misc utilities. No DOM, no storage. */
(function (global) {
  'use strict';
  var WL = (global.WL = global.WL || {});
  var DAY = 86400000;
  var pad = function (n) { return String(n).padStart(2, '0'); };

  function realTodayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parseKey(key) {
    var p = String(key).split('-').map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  }
  function keyFromUTC(d) {
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  function isKey(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseKey(s)); }
  function keyAdd(key, n) { return keyFromUTC(new Date(parseKey(key).getTime() + n * DAY)); }
  function dow(key) { return parseKey(key).getUTCDay(); } // 0 = Sunday

  function weekStartKey(key) { return keyAdd(key, -((dow(key) + 6) % 7)); }

  function isoWeekKey(key) {
    var monday = weekStartKey(key);
    var thursday = new Date(parseKey(monday).getTime() + 3 * DAY);
    var isoYear = thursday.getUTCFullYear();
    var jan4 = new Date(Date.UTC(isoYear, 0, 4));
    var jan4dow = (jan4.getUTCDay() + 6) % 7;
    var week1 = new Date(jan4.getTime() - jan4dow * DAY);
    var week = Math.round((parseKey(monday).getTime() - week1.getTime()) / (7 * DAY)) + 1;
    return isoYear + '-W' + pad(week);
  }

  function parseWeekKey(wk) {
    var m = /^(\d{4})-W(\d{1,2})$/.exec(String(wk || ''));
    if (!m) return null;
    return { year: Number(m[1]), week: Number(m[2]) };
  }
  function weekStartOfKey(wk) {
    var p = parseWeekKey(wk);
    if (!p) return weekStartKey(realTodayKey());
    var jan4 = new Date(Date.UTC(p.year, 0, 4));
    var jan4dow = (jan4.getUTCDay() + 6) % 7;
    var week1 = new Date(jan4.getTime() - jan4dow * DAY);
    return keyFromUTC(new Date(week1.getTime() + (p.week - 1) * 7 * DAY));
  }
  function weekKeyAdd(wk, n) { return isoWeekKey(keyAdd(weekStartOfKey(wk), 7 * n)); }
  function weekDays(wk) {
    var s = weekStartOfKey(wk);
    var out = [];
    for (var i = 0; i < 7; i++) out.push(keyAdd(s, i));
    return out;
  }
  function weekNumber(wk) { return parseWeekKey(wk) ? parseWeekKey(wk).week : 0; }
  function weekYear(wk) { return parseWeekKey(wk) ? parseWeekKey(wk).year : 0; }
  function weekOfMonth(wk) { return Math.ceil(weekNumber(wk) / 4.34); }

  var WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  function weekdayCN(key) { return WEEKDAYS[dow(key)]; }
  function weekdayShort(key) { return weekdayCN(key).replace('周', ''); }

  function fmtMD(key) { var d = parseKey(key); return (d.getUTCMonth() + 1) + '.' + pad(d.getUTCDate()); }
  function fmtMDCN(key) { var d = parseKey(key); return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日'; }
  function fmtRange(wk) { return fmtMD(weekStartOfKey(wk)) + ' – ' + fmtMD(keyAdd(weekStartOfKey(wk), 6)); }
  function fmtRangeCN(wk) { return fmtMDCN(weekStartOfKey(wk)) + ' – ' + fmtMDCN(keyAdd(weekStartOfKey(wk), 6)); }

  function daysBetween(a, b) { return Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / DAY); }
  function dayOfYear(key) {
    var d = parseKey(key);
    var start = Date.UTC(d.getUTCFullYear(), 0, 1);
    return Math.floor((d.getTime() - start) / DAY) + 1;
  }

  function humanDay(key, today) {
    if (!key) return '未排期';
    var diff = daysBetween(today, key);
    if (diff === 0) return '今天';
    if (diff === 1) return '明天';
    if (diff === -1) return '昨天';
    if (diff < 0) return '逾期 ' + (-diff) + ' 天';
    return fmtMD(key);
  }

  function greeting(date) {
    var h = date.getHours();
    if (h >= 5 && h < 12) return '早安';
    if (h >= 12 && h < 18) return '午安';
    if (h >= 18 && h < 23) return '晚上好';
    return '夜深了';
  }

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  function escapeHTML(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function uid(prefix) {
    var rnd = Math.random().toString(36).slice(2, 8);
    return (prefix || 'id') + '_' + Date.now().toString(36) + rnd;
  }

  function debounce(fn, wait) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, wait);
    };
  }

  function textTokens(text) {
    return String(text || '').split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  WL.util = {
    DAY: DAY, pad: pad, realTodayKey: realTodayKey, parseKey: parseKey, keyFromUTC: keyFromUTC,
    isKey: isKey, keyAdd: keyAdd, dow: dow, weekStartKey: weekStartKey, isoWeekKey: isoWeekKey,
    parseWeekKey: parseWeekKey, weekStartOfKey: weekStartOfKey, weekKeyAdd: weekKeyAdd,
    weekDays: weekDays, weekNumber: weekNumber, weekYear: weekYear, weekOfMonth: weekOfMonth,
    weekdayCN: weekdayCN, weekdayShort: weekdayShort, fmtMD: fmtMD, fmtMDCN: fmtMDCN,
    fmtRange: fmtRange, fmtRangeCN: fmtRangeCN, daysBetween: daysBetween, dayOfYear: dayOfYear,
    humanDay: humanDay, greeting: greeting, clamp: clamp, escapeHTML: escapeHTML, uid: uid,
    debounce: debounce, textTokens: textTokens
  };
})(typeof window !== 'undefined' ? window : globalThis);
