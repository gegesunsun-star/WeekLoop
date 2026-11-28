import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUI } from '../store/ui';
import { todayKey, getSettings, recordFocus, taskById } from '../db/repo';
import { Icon } from './Icons';

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = 880;
    g.gain.value = 0.12;
    o.connect(g).connect(ctx.destination);
    o.start();
    setTimeout(() => {
      o.stop();
      ctx.close();
    }, 320);
  } catch {
    /* no audio */
  }
}

function fmtClock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function PomodoroPanel() {
  const pomo = useUI((s) => s.pomo);
  const pomoDone = useUI((s) => s.pomoDone);
  const clearPomo = useUI((s) => s.clearPomo);
  const setPomoDone = useUI((s) => s.setPomoDone);
  const toast = useUI((s) => s.toast);
  const settings = useLiveQuery(() => getSettings(), []);
  const [title, setTitle] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!pomo?.taskId) {
      setTitle('');
      return;
    }
    taskById(pomo.taskId).then((t) => setTitle(t?.title || ''));
  }, [pomo?.taskId]);

  useEffect(() => {
    if (!pomo?.running) return;
    const iv = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(iv);
  }, [pomo?.running]);

  async function settle(early: boolean) {
    if (!pomo) return;
    const startMs = new Date(pomo.startedAt).getTime();
    const actualMin = early
      ? Math.max(1, Math.round((Date.now() - startMs) / 60000))
      : pomo.plannedMin;
    await recordFocus({
      date: todayKey(),
      taskId: pomo.taskId,
      plannedMin: pomo.plannedMin,
      startedAt: pomo.startedAt,
      endedAt: new Date().toISOString(),
      actualMin,
    });
    if (settings?.focusSound !== false) beep();
    setPomoDone({
      message: pomo.taskId && title ? `「${title}」完成一个番茄` : '完成一个番茄',
      actualMin,
    });
    clearPomo();
  }

  // auto-settle on time up
  useEffect(() => {
    if (!pomo?.running) return;
    if (Date.now() >= new Date(pomo.endsAt).getTime()) settle(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, pomo?.running, pomo?.endsAt]);

  if (!pomo && !pomoDone) return null;

  if (pomoDone) {
    return (
      <div className="pomo is-done">
        <div className="pomo-ring">
          <span style={{ color: '#fff', fontSize: 22 }}>✓</span>
        </div>
        <div className="pomo-info">
          <div className="pomo-kicker">番茄完成</div>
          <div className="pomo-title">{pomoDone.message}</div>
          <div className="pomo-sub">本次专注 {pomoDone.actualMin} 分钟</div>
          <div className="pomo-acts">
            <button className="btn mini primary" onClick={() => setPomoDone(null)}>
              知道了
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalMs = new Date(pomo!.endsAt).getTime() - new Date(pomo!.startedAt).getTime();
  const remainingMs = new Date(pomo!.endsAt).getTime() - Date.now();
  const pct = totalMs > 0 ? Math.min(100, Math.max(0, 100 - (remainingMs / totalMs) * 100)) : 100;

  return (
    <div className="pomo" style={{ '--pct': pct } as React.CSSProperties}>
      <div className="pomo-ring">
        <div className="pomo-clock">
          <b>{fmtClock(remainingMs)}</b>
        </div>
      </div>
      <div className="pomo-info">
        <div className="pomo-kicker">专注中 · {pomo!.plannedMin} 分钟</div>
        <div className="pomo-title">{title || '自由专注'}</div>
        <div className="pomo-sub">完成后会自动记录</div>
        <div className="pomo-acts">
          <button className="btn mini" onClick={() => settle(true)}>
            <Icon name="check" size={13} /> 提前完成
          </button>
          <button className="btn mini ghost" onClick={() => { clearPomo(); toast('已放弃本次番茄'); }}>
            放弃
          </button>
        </div>
      </div>
    </div>
  );
}
