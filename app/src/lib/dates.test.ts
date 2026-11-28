import { describe, it, expect } from 'vitest';
import {
  isoWeekKey, weekStartOfKey, weekDays, weekKeyAdd, weekNumber, weekYear,
  keyAdd, dow, fmtMD, fmtRange, fmtMDCN, humanDay, greeting, clamp, textTokens, daysBetween,
  parseWeekKey,
} from './dates';

describe('dates', () => {
  it('ISO week fixtures', () => {
    expect(isoWeekKey('2026-11-23')).toBe('2026-W48'); // Monday
    expect(isoWeekKey('2026-01-01')).toBe('2026-W01'); // Thursday, cross-year week
    expect(isoWeekKey('2026-12-28')).toBe('2026-W53');
    expect(isoWeekKey('2025-12-29')).toBe('2026-W01'); // Monday of ISO 2026 W01
  });

  it('week start and days', () => {
    expect(weekStartOfKey('2026-W48')).toBe('2026-11-23');
    const days = weekDays('2026-W48');
    expect(days[0]).toBe('2026-11-23');
    expect(days[6]).toBe('2026-11-29');
  });

  it('week key add across year boundary', () => {
    expect(weekKeyAdd('2026-W53', 1)).toBe('2027-W01');
    expect(weekKeyAdd('2026-W48', -1)).toBe('2026-W47');
  });

  it('week number / year', () => {
    expect(weekNumber('2026-W48')).toBe(48);
    expect(weekYear('2026-W48')).toBe(2026);
  });

  it('key math', () => {
    expect(keyAdd('2026-11-30', -7)).toBe('2026-11-23');
    expect(keyAdd('2026-11-23', 1)).toBe('2026-11-24');
    expect(dow('2026-11-23')).toBe(1); // Monday
  });

  it('formatting', () => {
    expect(fmtMD('2026-11-23')).toBe('11.23');
    expect(fmtMDCN('2026-11-23')).toBe('11月23日');
    expect(fmtRange('2026-W48')).toBe('11.23 – 11.29');
  });

  it('humanDay', () => {
    expect(humanDay('2026-11-23', '2026-11-23')).toBe('今天');
    expect(humanDay('2026-11-24', '2026-11-23')).toBe('明天');
    expect(humanDay('2026-11-22', '2026-11-23')).toBe('昨天');
    expect(humanDay('2026-11-20', '2026-11-23')).toBe('逾期 3 天');
    expect(humanDay(null, '2026-11-23')).toBe('未排期');
  });

  it('greeting', () => {
    expect(greeting(new Date(2026, 0, 1, 9))).toBe('早安');
    expect(greeting(new Date(2026, 0, 1, 13))).toBe('午安');
    expect(greeting(new Date(2026, 0, 1, 20))).toBe('晚上好');
    expect(greeting(new Date(2026, 0, 1, 2))).toBe('夜深了');
  });

  it('clamp and textTokens', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
    expect(textTokens('a\nb\n\nc')).toEqual(['a', 'b', 'c']);
  });

  it('AC-W10 W53 跨年周区间', () => {
    expect(fmtRange('2026-W53')).toBe('12.28 – 01.03');
    expect(weekDays('2026-W53')[0]).toBe('2026-12-28');
    expect(weekDays('2026-W53')[6]).toBe('2027-01-03');
    expect(weekNumber('2026-W53')).toBe(53);
  });

  it('AC-T04 daysBetween 剩余天数', () => {
    expect(daysBetween('2026-11-23', '2026-11-29')).toBe(6);
    expect(daysBetween('2026-11-23', '2026-11-23')).toBe(0);
    expect(daysBetween('2026-11-25', '2026-11-23')).toBe(-2);
  });

  it('AC-W02 parseWeekKey', () => {
    expect(parseWeekKey('2026-W47')).toEqual({ year: 2026, week: 47 });
    expect(parseWeekKey('2026-W53')).toEqual({ year: 2026, week: 53 });
    expect(parseWeekKey('bad')).toBeNull();
  });
});
