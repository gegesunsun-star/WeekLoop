import { describe, it, expect } from 'vitest';
import { parseInput } from './parse';
import type { LongTask } from './types';

const TODAY = '2026-11-23';
const LONGS: LongTask[] = [{ id: 'lt1', title: '毕业论文' } as LongTask];

describe('parseInput', () => {
  it('title + tag + priority + estimate', () => {
    const r = parseInput('明天 交房租 #生活 !2 ~10m', { today: TODAY, longTasks: [] });
    expect(r.title).toBe('交房租');
    expect(r.date).toBe('2026-11-24');
    expect(r.priority).toBe(2);
    expect(r.tags).toEqual(['生活']);
    expect(r.estimateMin).toBe(10);
  });

  it('next-week + long task', () => {
    const r = parseInput('下周一 汇报 @毕业论文', { today: TODAY, longTasks: LONGS });
    expect(r.date).toBe('2026-11-30');
    expect(r.longTaskId).toBe('lt1');
    expect(r.longTaskTitle).toBe('毕业论文');
  });

  it('plain weekday resolves next occurrence', () => {
    expect(parseInput('周三 评审', { today: TODAY }).date).toBe('2026-11-25');
  });

  it('estimate hours', () => {
    expect(parseInput('~1.5h 深度工作', { today: TODAY }).estimateMin).toBe(90);
  });

  it('inbox', () => {
    const r = parseInput('/inbox 研究一下配额', { today: TODAY });
    expect(r.inbox).toBe(true);
    expect(r.date).toBeNull();
    expect(r.title).toBe('研究一下配额');
  });

  it('no false-positive date', () => {
    expect(parseInput('找老王聊 3 个问题', { today: TODAY }).date).toBeNull();
  });

  it('M月D日 rolls to next year when past', () => {
    expect(parseInput('3月5日 体检', { today: TODAY }).date).toBe('2027-03-05');
  });

  it('AC-A01 多标签与连续 token', () => {
    const r = parseInput('今天 交房租 #生活 #重要 !1 ~30m', { today: TODAY });
    expect(r.date).toBe('2026-11-23');
    expect(r.tags).toEqual(['生活', '重要']);
    expect(r.priority).toBe(1);
    expect(r.estimateMin).toBe(30);
  });

  it('日期词表：后天/大后天/本周X/下下周X/星期X/礼拜X', () => {
    expect(parseInput('后天 看牙', { today: TODAY }).date).toBe('2026-11-25');
    expect(parseInput('大后天 复诊', { today: TODAY }).date).toBe('2026-11-26');
    expect(parseInput('本周五 提交', { today: TODAY }).date).toBe('2026-11-27');
    expect(parseInput('下下周一 复盘', { today: TODAY }).date).toBe('2026-12-07');
    expect(parseInput('星期天 休息', { today: TODAY }).date).toBe('2026-11-29');
    expect(parseInput('礼拜六 聚会', { today: TODAY }).date).toBe('2026-11-28');
  });

  it('N天后 / N周后 / ISO / M/D', () => {
    expect(parseInput('3天后 交报告', { today: TODAY }).date).toBe('2026-11-26');
    expect(parseInput('2周后 检查', { today: TODAY }).date).toBe('2026-12-07');
    expect(parseInput('2026-12-01 发布', { today: TODAY }).date).toBe('2026-12-01');
    expect(parseInput('12/24 平安夜', { today: TODAY }).date).toBe('2026-12-24');
  });

  it('dateConflict 标记冲突', () => {
    const r = parseInput('明天 交房租 后天 看牙', { today: TODAY });
    expect(r.dateConflict).toBe(true);
  });
});
