// Natural-language task parser (PRD §7.1), ported from prototype/js/parse.js.
import { pad, fmtMD, weekdayShort, keyAdd, weekStartKey, isKey, realTodayKey } from './dates';
import type { LongTask } from './types';

export interface ParseToken {
  type: string;
  raw: string;
  value: string;
}

export interface ParsedInput {
  title: string;
  date: string | null;
  dateConflict: boolean;
  priority: number;
  tags: string[];
  estimateMin: number;
  longTaskId: string | null;
  longTaskTitle: string | null;
  inbox: boolean;
  tokens: ParseToken[];
}

const WD: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 };

export function parseInput(raw: string, ctx?: { today?: string; longTasks?: LongTask[] }): ParsedInput {
  const today = ctx?.today || realTodayKey();
  const longTasks = (ctx?.longTasks || []).filter((t) => !t.deletedAt);
  let rest = ' ' + String(raw || '') + ' ';
  const tokens: ParseToken[] = [];
  const out: ParsedInput = {
    title: '',
    date: null,
    dateConflict: false,
    priority: 0,
    tags: [],
    estimateMin: 0,
    longTaskId: null,
    longTaskTitle: null,
    inbox: false,
    tokens,
  };

  function addToken(type: string, rawText: string, value = '') {
    tokens.push({ type, raw: String(rawText).trim(), value: value || '' });
  }
  function take(re: RegExp, onMatch: (m: RegExpExecArray) => void): boolean {
    const m = re.exec(rest);
    if (!m) return false;
    const matched = m[0];
    rest = rest.replace(matched, ' ');
    onMatch(m);
    return true;
  }
  function setDate(key: string, raw: string) {
    if (out.date && out.date !== key) out.dateConflict = true;
    out.date = key;
    addToken('date', raw, `${fmtMD(key)} ${weekdayShort(key)}`);
  }

  take(/(?:^|\s)\/inbox(?=\s|$)/i, (m) => {
    out.inbox = true;
    addToken('inbox', m[0], '收集箱');
  });

  take(/(?:^|\s)@([^\s@，,。;；]+)/, (m) => {
    const term = m[1];
    const found = longTasks.find((t) => t.title.indexOf(term) >= 0 || term.indexOf(t.title) >= 0);
    if (found) {
      out.longTaskId = found.id;
      out.longTaskTitle = found.title;
      addToken('long', '@' + term, found.title);
    } else {
      addToken('long-unknown', '@' + term, '未匹配');
    }
  });

  take(/(?:^|\s)!([1-3])(?=\s|$|[^\x00-\x7F])/, (m) => {
    out.priority = Number(m[1]);
    addToken('priority', '!' + m[1], 'P' + m[1]);
  });

  const tagRe = /(?:^|\s)#([^\s#，,。;；]+)/;
  let guard = 0;
  while (guard++ < 8 && tagRe.test(rest)) {
    take(tagRe, (m) => {
      out.tags.push(m[1]);
      addToken('tag', '#' + m[1], '#' + m[1]);
    });
  }

  take(/(?:^|\s)~(\d+(?:\.\d+)?)(h|m)(?=\s|$)/i, (m) => {
    const n = parseFloat(m[1]);
    out.estimateMin = Math.round(m[2].toLowerCase() === 'h' ? n * 60 : n);
    addToken('estimate', m[0], '~' + out.estimateMin + 'm');
  });

  const iso = /(?:^|\s)(\d{4})-(\d{1,2})-(\d{1,2})(?=\s|$)/;
  take(iso, (m) => setDate(`${m[1]}-${pad(m[2])}-${pad(m[3])}`, m[0]));

  take(/(?:^|\s)下下周([一二三四五六日天])/, (m) => {
    setDate(keyAdd(weekStartKey(today), 14 + WD[m[1]] - 1), m[0]);
  });
  take(/(?:^|\s)下周([一二三四五六日天])/, (m) => {
    setDate(keyAdd(weekStartKey(today), 7 + WD[m[1]] - 1), m[0]);
  });
  take(/(?:^|\s)(?:本周|这周)([一二三四五六日天])/, (m) => {
    setDate(keyAdd(weekStartKey(today), WD[m[1]] - 1), m[0]);
  });
  take(/(?:^|\s)(?:周|星期|礼拜)([一二三四五六日天])/, (m) => {
    let d = keyAdd(weekStartKey(today), WD[m[1]] - 1);
    if (d < today) d = keyAdd(d, 7);
    setDate(d, m[0]);
  });

  take(/(?:^|\s)大后天/, (m) => setDate(keyAdd(today, 3), m[0]));
  take(/(?:^|\s)后天/, (m) => setDate(keyAdd(today, 2), m[0]));
  take(/(?:^|\s)(?:明天|明日)/, (m) => setDate(keyAdd(today, 1), m[0]));
  take(/(?:^|\s)(?:今天|今日)/, (m) => setDate(today, m[0]));

  take(/(?:^|\s)(\d+)天后/, (m) => setDate(keyAdd(today, Number(m[1])), m[0]));
  take(/(?:^|\s)(\d+)周后/, (m) => setDate(keyAdd(today, Number(m[1]) * 7), m[0]));

  take(/(?:^|\s)(\d{1,2})月(\d{1,2})[日号]?/, (m) => {
    const y = Number(today.slice(0, 4));
    let key = `${y}-${pad(m[1])}-${pad(m[2])}`;
    if (!isKey(key)) return;
    if (key < today) key = `${y + 1}-${pad(m[1])}-${pad(m[2])}`;
    setDate(key, m[0]);
  });

  take(/(?:^|\s)(\d{1,2})[/-](\d{1,2})(?=\s|$)/, (m) => {
    const y = Number(today.slice(0, 4));
    let key = `${y}-${pad(m[1])}-${pad(m[2])}`;
    if (!isKey(key)) return;
    if (key < today) key = `${y + 1}-${pad(m[1])}-${pad(m[2])}`;
    setDate(key, m[0]);
  });

  if (out.inbox) out.date = null;
  out.title = rest.replace(/\s+/g, ' ').trim();
  return out;
}
