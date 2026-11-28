import { describe, it, expect } from 'vitest';
import { serializeHlc, parseHlc, compareHlc, nextHlc } from './hlc';

describe('hlc', () => {
  it('serialize/parse roundtrip', () => {
    const h = { ts: 1000, counter: 5, deviceId: 'dev-a' };
    expect(parseHlc(serializeHlc(h))).toEqual(h);
  });

  it('parseHlc rejects malformed input', () => {
    expect(parseHlc(null)).toBeNull();
    expect(parseHlc('')).toBeNull();
    expect(parseHlc('a:b')).toBeNull();
    expect(parseHlc('1:2:')).toBeNull();
    expect(parseHlc('x:2:d')).toBeNull();
  });

  it('compareHlc orders by ts, then counter, then deviceId', () => {
    const a = { ts: 1, counter: 0, deviceId: 'x' };
    const b = { ts: 2, counter: 0, deviceId: 'x' };
    expect(compareHlc(a, b)).toBe(-1);
    expect(compareHlc(b, a)).toBe(1);
    const c = { ts: 1, counter: 1, deviceId: 'x' };
    expect(compareHlc(a, c)).toBe(-1);
    const d = { ts: 1, counter: 0, deviceId: 'y' };
    expect(compareHlc(a, d)).toBe(-1); // 'x' < 'y'
    expect(compareHlc(a, a)).toBe(0);
  });

  it('nextHlc advances counter on same ts', () => {
    expect(nextHlc({ ts: 100, counter: 3, deviceId: 'd' }, 'd', 100)).toEqual({ ts: 100, counter: 4, deviceId: 'd' });
  });

  it('nextHlc jumps ts when wall clock is ahead', () => {
    expect(nextHlc({ ts: 100, counter: 3, deviceId: 'd' }, 'd', 200)).toEqual({ ts: 200, counter: 0, deviceId: 'd' });
  });

  it('nextHlc starts from null', () => {
    expect(nextHlc(null, 'd', 42)).toEqual({ ts: 42, counter: 0, deviceId: 'd' });
  });
});
