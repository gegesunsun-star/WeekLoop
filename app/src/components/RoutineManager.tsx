import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUI } from '../store/ui';
import { Icon } from './Icons';
import {
  getRoutines, addRoutine, updateRoutine, archiveRoutine, restoreRoutine, todayKey, currentWeekKey,
} from '../db/repo';
import type { Routine, RoutineSchedule } from '../lib/types';
import { fmtMD, weekDays, weekdayShort } from '../lib/dates';

const SLOT: Record<string, string> = { morning: '早上', afternoon: '下午', evening: '晚上', anytime: '随时' };

const WD = [1, 2, 3, 4, 5, 6, 7];

function scheduleLabel(r: Routine): string {
  if (r.schedule.type === 'daily') return '每天';
  if (r.schedule.type === 'weekly') return `每周 ${r.schedule.days.map((d) => weekdayShort(weekDays(currentWeekKey())[d - 1] || weekDays(currentWeekKey())[0])).join('·')}`;
  return `每周 ${r.schedule.times} 次`;
}

export function RoutineManager() {
  const routines = useLiveQuery(() => getRoutines(), []);
  const toast = useUI((s) => s.toast);
  const [editing, setEditing] = useState<Routine | null>(null);

  const active = (routines || []).filter((r) => !r.archivedAt);
  const archived = (routines || []).filter((r) => r.archivedAt);

  const startEdit = (r: Routine) => setEditing(r);
  const cancelEdit = () => setEditing(null);

  const save = async (fields: {
    title: string; icon: string; timeSlot: string; schedule: RoutineSchedule; startDate: string | null; endDate: string | null;
  }) => {
    const body = {
      title: fields.title,
      icon: fields.icon,
      timeSlot: fields.timeSlot as Routine['timeSlot'],
      schedule: fields.schedule,
      startDate: fields.startDate,
      endDate: fields.endDate,
    };
    const isEdit = !!(editing && editing.id);
    const res = isEdit
      ? await updateRoutine(editing.id, body)
      : await addRoutine(body);
    if (res.ok) {
      toast(isEdit ? '已保存' : '已添加节律');
      setEditing(null);
    } else {
      toast(res.reason || '保存失败');
    }
  };

  const remove = async (r: Routine) => {
    await archiveRoutine(r.id);
    toast('已归档（历史记录保留）');
  };
  const restore = async (r: Routine) => {
    await restoreRoutine(r.id);
    toast('已恢复');
  };

  return (
    <div>
      {!editing ? (
        <>
          <div className="rm-list">
            {active.map((r) => (
              <div key={r.id} className="rm-item">
                <span style={{ fontSize: 18 }}>{r.icon}</span>
                <div className="rm-item-main">
                  <b>{r.title}</b>
                  <small>
                    {scheduleLabel(r)} · {SLOT[r.timeSlot]}
                    {r.endDate ? ` · 至 ${fmtMD(r.endDate)}` : ''}
                  </small>
                </div>
                <button className="icon-btn small" onClick={() => startEdit(r)} aria-label="编辑">
                  <Icon name="pen" size={14} />
                </button>
                <button className="icon-btn small" onClick={() => remove(r)} aria-label="归档">
                  <Icon name="archive" size={14} />
                </button>
              </div>
            ))}
            {active.length === 0 && <div className="empty-line">还没有节律，点「添加节律」开始。</div>}
          </div>
          <div className="rm-add">
            <button className="btn" onClick={() => startEdit({ id: '', title: '', icon: '✅', schedule: { type: 'daily' }, timeSlot: 'anytime', startDate: todayKey(), endDate: null, sortKey: '', archivedAt: null })}>
              <Icon name="plus" size={14} /> 添加节律
            </button>
          </div>
          {archived.length > 0 && (
            <div className="rm-arch">
              <div className="rm-arch-head">已归档</div>
              <div className="rm-list">
                {archived.map((r) => (
                  <div key={r.id} className="rm-item is-arch">
                    <span style={{ fontSize: 16 }}>{r.icon}</span>
                    <div className="rm-item-main">
                      <b>{r.title}</b>
                      <small>{scheduleLabel(r)}</small>
                    </div>
                    <button className="btn small" onClick={() => restore(r)}>恢复</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <RoutineForm initial={editing} onSave={save} onCancel={cancelEdit} />
      )}
    </div>
  );
}

function RoutineForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: Routine;
  onSave: (f: { title: string; icon: string; timeSlot: string; schedule: RoutineSchedule; startDate: string | null; endDate: string | null }) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial.title || '');
  const [icon, setIcon] = useState(initial.icon || '✅');
  const [timeSlot, setTimeSlot] = useState<string>(initial.timeSlot || 'anytime');
  const [type, setType] = useState<'daily' | 'weekly' | 'timesPerWeek'>(initial.schedule.type || 'daily');
  const [days, setDays] = useState<number[]>(initial.schedule.type === 'weekly' ? initial.schedule.days : [1, 3, 5]);
  const [times, setTimes] = useState<number>(initial.schedule.type === 'timesPerWeek' ? initial.schedule.times : 3);
  const [startDate, setStartDate] = useState<string | null>(initial.startDate || null);
  const [endDate, setEndDate] = useState<string | null>(initial.endDate || null);

  const toggleDay = (d: number) =>
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort()));

  const submit = () => {
    const schedule: RoutineSchedule =
      type === 'daily' ? { type: 'daily' }
      : type === 'weekly' ? { type: 'weekly', days }
      : { type: 'timesPerWeek', times };
    onSave({ title, icon, timeSlot, schedule, startDate, endDate });
  };

  return (
    <div className="rm-form">
      <div className="rm-row">
        <label style={{ maxWidth: 84 }} className="rm-icon">
          <span>图标</span>
          <input value={icon} maxLength={4} onChange={(e) => setIcon(e.target.value)} />
        </label>
        <label>
          <span>名称</span>
          <input value={title} placeholder="例如：晨间阅读" autoFocus onChange={(e) => setTitle(e.target.value)} />
        </label>
      </div>
      <div className="rm-row">
        <label>
          <span>时段</span>
          <select value={timeSlot} onChange={(e) => setTimeSlot(e.target.value)}>
            <option value="morning">早上</option>
            <option value="afternoon">下午</option>
            <option value="evening">晚上</option>
            <option value="anytime">随时</option>
          </select>
        </label>
        <label>
          <span>频率</span>
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="daily">每天</option>
            <option value="weekly">每周固定几天</option>
            <option value="timesPerWeek">每周 N 次</option>
          </select>
        </label>
      </div>

      {type === 'weekly' && (
        <div className="rm-days">
          {WD.map((d) => (
            <label key={d} className={`wd${days.includes(d) ? ' on' : ''}`}>
              <input
                type="checkbox"
                checked={days.includes(d)}
                onChange={() => toggleDay(d)}
              />
              {weekdayShort(weekDays(currentWeekKey())[d - 1])}
            </label>
          ))}
        </div>
      )}
      {type === 'timesPerWeek' && (
        <div className="rm-row">
          <label>
            <span>每周次数（1–7）</span>
            <input type="number" min={1} max={7} value={times} onChange={(e) => setTimes(Number(e.target.value))} />
          </label>
        </div>
      )}

      <div className="rm-row">
        <label>
          <span>开始日期（留空=不限）</span>
          <input type="date" value={startDate || ''} onChange={(e) => setStartDate(e.target.value || null)} />
        </label>
        <label>
          <span>结束日期（留空=不限）</span>
          <input type="date" value={endDate || ''} onChange={(e) => setEndDate(e.target.value || null)} />
        </label>
      </div>

      <div className="rm-actions">
        <button className="btn ghost" onClick={onCancel}>取消</button>
        <button className="btn primary" onClick={submit}>保存</button>
      </div>
    </div>
  );
}
