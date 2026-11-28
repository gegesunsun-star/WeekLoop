import { useEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUI } from '../store/ui';
import { Icon } from '../components/Icons';
import { TaskRow } from '../components/TaskRow';
import { RoutineManager } from '../components/RoutineManager';
import { parseInput, type ParseToken } from '../lib/parse';
import {
  keyAdd, greeting, fmtMDCN, weekdayCN, weekDays, dayOfYear, daysBetween, isKey, weekNumber,
} from '../lib/dates';
import { routineStreak, routineWeekStat } from '../lib/metrics';
import type { Routine, Checkin } from '../lib/types';
import {
  todayKey, currentWeekKey, getSettings, getCheckins, tasksOnDay, overdueList, inboxList,
  doneOnDay, routinesOnDay, toggleCheckin, skipRoutine, focusDayStats, setFocus, dayLog,
  addTask, deleteTask, liveLongTasks,
} from '../db/repo';

const DEFAULT_PROMPTS = [
  '今天最重要的一件事是什么？',
  '完成哪一件事，今天就值了？',
  '如果今天只能推进一件事，选哪件？',
  '今天想给未来的自己留下什么？',
  '此刻最该放下的是什么？',
];

const SLOT: Record<string, string> = { morning: '早上', afternoon: '下午', evening: '晚上', anytime: '随时' };

function tokenChip(t: ParseToken) {
  switch (t.type) {
    case 'date': return <span key={t.raw} className="chip date">{t.value}</span>;
    case 'priority': return <span key={t.raw} className="chip prio">{t.value}</span>;
    case 'tag': return <span key={t.raw} className="chip tag">{t.value}</span>;
    case 'estimate': return <span key={t.raw} className="chip">{t.value}</span>;
    case 'inbox': return <span key={t.raw} className="chip inbox">收集箱</span>;
    case 'long': return <span key={t.raw} className="chip tag">@{t.value}</span>;
    default: return <span key={t.raw} className="chip warn">{t.value || t.raw}</span>;
  }
}

function RoutineRow({
  routine, checkins, dateKey, today, currentWeek, editable,
}: {
  routine: Routine; checkins: Checkin[]; dateKey: string; today: string; currentWeek: string; editable: boolean;
}) {
  const toast = useUI((s) => s.toast);
  const [expanded, setExpanded] = useState(false);
  const c = checkins.find((x) => x.routineId === routine.id && x.date === dateKey);
  const done = c?.status === 'done';
  const skipped = c?.status === 'skipped';
  const streak = routineStreak(routine, checkins, today);
  const stat = routineWeekStat(routine, currentWeek, checkins, currentWeek, today);
  const days = weekDays(currentWeek);

  const onCheck = async () => {
    if (!editable) return;
    await toggleCheckin(routine.id, dateKey);
  };
  const onSkip = async () => {
    if (!editable) return;
    await skipRoutine(routine.id, dateKey);
    toast('已跳过（不计入达成率）');
  };

  return (
    <div className={`routine${done ? ' is-done' : ''}${skipped ? ' is-skip' : ''}`}>
      <button
        className={`r-check${!editable ? ' is-locked' : ''}`}
        onClick={onCheck}
        disabled={!editable}
        aria-label={done ? '取消打卡' : '打卡'}
      >
        {done ? <Icon name="check" size={13} /> : null}
      </button>
      <div className="r-main">
        <button className="r-head" onClick={() => setExpanded((v) => !v)}>
          <span className="r-emoji">{routine.icon}</span>
          <span className="r-title">{routine.title}</span>
          <span className="r-slot">{SLOT[routine.timeSlot]}</span>
        </button>
        <div className="r-meta">
          {streak > 0 && (
            <span className="streak">
              <Icon name="flame" size={12} /> {streak} 天
            </span>
          )}
          <span>本周 {stat.done}/{stat.target}</span>
          {skipped && <span className="skip-note">已跳过</span>}
          {editable && (
            <button className="link-btn muted" onClick={onSkip}>跳过</button>
          )}
        </div>
        {expanded && (
          <div className="r-dots">
            {days.map((d) => {
              const dc = checkins.find((x) => x.routineId === routine.id && x.date === d);
              const isFuture = d > today;
              const isPast = d < today;
              const isToday = d === today;
              const cls = `dot${dc?.status === 'done' ? ' done' : ''}${dc?.status === 'skipped' ? ' skipped' : ''}${isToday ? ' today' : ''}${isFuture ? ' future' : ''}`;
              const clickable = (isPast || isToday) && editable;
              return (
                <button
                  key={d}
                  className={cls}
                  disabled={!clickable}
                  onClick={async () => { await toggleCheckin(routine.id, d); }}
                  title={`${fmtMDCN(d)}${dc?.status === 'done' ? ' · 已打卡' : dc?.status === 'skipped' ? ' · 已跳过' : ''}`}
                >
                  {Number(d.slice(8, 10))}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function Group({
  title, count, danger, collapsed, onToggle, children,
}: {
  title: string; count: number; danger?: boolean; collapsed: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <div className="group">
      <button className={`group-head${danger ? ' bad' : ''}`} onClick={onToggle}>
        <span className="gh-left">
          {title}
          <span className="count">{count}</span>
        </span>
        <span className={`gh-chev${collapsed ? '' : ' open'}`}>
          <Icon name="chev-down" size={14} />
        </span>
      </button>
      {!collapsed && <div className="task-list">{children}</div>}
    </div>
  );
}

export function TodayPage() {
  const { date } = useParams();
  const navigate = useNavigate();
  const toast = useUI((s) => s.toast);
  const openModal = useUI((s) => s.openModal);
  const startPomo = useUI((s) => s.startPomo);

  const today = todayKey();
  const currentWeek = currentWeekKey();

  const viewDate = useMemo(() => (date && isKey(date) ? date : today), [date, today]);
  const viewOffset = daysBetween(today, viewDate);
  const readonly = viewOffset < 0;
  const lockToggle = viewOffset > 0;
  const editable = viewOffset === 0;
  const dayLabel = viewOffset === 0 ? '今天' : viewOffset === 1 ? '明天' : viewOffset === -1 ? '昨天'
    : viewOffset > 0 ? `${viewOffset} 天后` : `${-viewOffset} 天前`;
  const focusTitle = viewOffset === 0 ? '今日聚焦' : viewOffset === 1 ? '明日聚焦' : viewOffset === -1 ? '昨日聚焦'
    : viewOffset > 0 ? '提前聚焦' : '回看聚焦';

  const settings = useLiveQuery(() => getSettings(), []);
  const longTasks = useLiveQuery(() => liveLongTasks(), []);
  const checkins = useLiveQuery(() => getCheckins(), []);
  const overdue = useLiveQuery(() => overdueList(), []);
  const inbox = useLiveQuery(() => inboxList(), []);
  const dayTasks = useLiveQuery(() => tasksOnDay(viewDate), [viewDate]);
  const doneTasks = useLiveQuery(() => doneOnDay(viewDate), [viewDate]);
  const routines = useLiveQuery(() => routinesOnDay(viewDate), [viewDate]);
  const focusText = useLiveQuery(async () => (await dayLog(viewDate))?.focusText || '', [viewDate]);
  const focusStat = useLiveQuery(() => focusDayStats(viewDate), [viewDate]);

  const [qa, setQa] = useState('');
  const [overCollapsed, setOverCollapsed] = useState(false);
  const [todayCollapsed, setTodayCollapsed] = useState(false);
  const [doneCollapsed, setDoneCollapsed] = useState(true);
  const [inboxCollapsed, setInboxCollapsed] = useState(true);
  const focusTimer = useRef<number | null>(null);
  // 聚焦输入用本地草稿，避免受 IndexedDB 异步回写干扰导致打字卡顿/语音输入中断
  const [focusDraft, setFocusDraft] = useState('');
  const focusSeeded = useRef<string>('');

  useEffect(() => {
    if (focusText != null && focusSeeded.current !== viewDate) {
      focusSeeded.current = viewDate;
      setFocusDraft(focusText || '');
    }
  }, [viewDate, focusText]);

  // redirect invalid date params
  if (date && !isKey(date)) {
    return <Navigate to="/today" replace />;
  }

  const active = (dayTasks || []).filter((t) => t.status !== 'done');
  const nextWithEstimate = active.find((t) => t.estimateMin > 0);

  let hint: { text: ReactNode; cls: string } = { text: '给自己定一个小目标', cls: 'calm' };
  if (editable && overdue && overdue.length > 0) {
    hint = { text: <>有 <b>{overdue.length}</b> 项逾期，先处理它？</>, cls: 'warn' };
  } else if (editable && nextWithEstimate) {
    hint = { text: <>今天先搞定「<b>{nextWithEstimate.title}</b>」</>, cls: '' };
  } else if (editable && active.length === 0 && (doneTasks?.length || 0) > 0) {
    hint = { text: '今天都完成啦，好样的', cls: 'calm' };
  } else if (!editable) {
    hint = {
      text: readonly ? '回看过去，是为了更好地向前' : '提前安排，未来更从容',
      cls: 'calm',
    };
  }

  const prompt = useMemo(() => {
    const list = (settings?.prompts?.length ? settings.prompts : DEFAULT_PROMPTS);
    return list[dayOfYear(viewDate) % list.length];
  }, [settings?.prompts, viewDate]);

  const onFocusChange = (text: string) => {
    if (focusTimer.current) window.clearTimeout(focusTimer.current);
    focusTimer.current = window.setTimeout(() => setFocus(viewDate, text), 800);
  };

  const parsed = useMemo(() => parseInput(qa, { today: viewDate, longTasks: longTasks || [] }), [qa, viewDate, longTasks]);

  const submitQuick = async () => {
    const raw = qa.trim();
    if (!raw) return;
    const plannedDate = parsed.inbox ? null : parsed.date || viewDate;
    const t = await addTask({
      title: parsed.title,
      plannedDate,
      priority: parsed.priority,
      tags: parsed.tags,
      estimateMin: parsed.estimateMin,
      longTaskId: parsed.longTaskId,
      subTaskId: null,
    });
    if (t) {
      toast(`已添加「${t.title}」${plannedDate ? ` · ${fmtMDCN(plannedDate)}` : ' · 收集箱'}`, {
        actionLabel: '撤销',
        action: () => deleteTask(t.id),
      });
    }
    setQa('');
  };

  const onQaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitQuick();
    } else if (e.key === 'Escape') {
      setQa('');
    }
  };

  const openManager = () => {
    openModal({ title: '管理每日节律', body: <RoutineManager /> });
  };

  const userName = settings?.userName || '';

  return (
    <div className={viewOffset !== 0 ? 'view-offset' : ''}>
      <div className="page-head">
        <div>
          <div className="eyebrow-row">
            <div className="eyebrow">TODAY · {weekdayCN(viewDate)}</div>
            <div className="date-switch">
              <button className="ds-arrow" onClick={() => navigate(`/today/${keyAdd(viewDate, -1)}`)} aria-label="前一天">
                <Icon name="chev-left" size={15} />
              </button>
              <button className="ds-label" onClick={() => navigate('/today')} title="回到今天">
                <span className="ds-mode">{dayLabel}</span>
                <span className="ds-date">{fmtMDCN(viewDate)}</span>
              </button>
              <button className="ds-arrow" onClick={() => navigate(`/today/${keyAdd(viewDate, 1)}`)} aria-label="后一天">
                <Icon name="chev-right" size={15} />
              </button>
            </div>
          </div>
          <h1>{greeting(new Date())}{userName ? `，${userName}` : ''}</h1>
          <div className="sub">
            {fmtMDCN(viewDate)} · 第 {weekNumber(currentWeek)} 周
            {!editable && <> · <span className="muted">{readonly ? '只读回看' : '提前规划'}</span></>}
          </div>
        </div>
        <div className="head-actions">
          {!editable && (
            <button className="btn" onClick={() => navigate('/today')}>回到今天</button>
          )}
        </div>
      </div>

      <section className={`card focus-card${readonly ? ' is-readonly' : ''}`}>
        <div className="focus-top">
          <div className="card-head">
            <div>
              <h2>{focusTitle}</h2>
              <button className={`hint-chip ${hint.cls}`} onClick={() => document.getElementById('focus-input')?.focus()}>
                <Icon name="target" size={12} /> {hint.text}
              </button>
            </div>
          </div>
        </div>
        <textarea
          id="focus-input"
          className="focus-input"
          rows={2}
          maxLength={140}
          readOnly={readonly}
          placeholder={prompt}
          value={focusDraft}
          onChange={(e) => {
            const v = e.target.value;
            setFocusDraft(v);
            onFocusChange(v);
          }}
        />
        <div className="focus-foot">
          <div className="focus-tools">
            <span className="counter">{focusDraft.length}/140</span>
          </div>
          <div className="focus-side">
            <span className="focus-stat">
              <b>{focusStat?.count || 0}</b> 个番茄 · <b>{focusStat?.minutes || 0}</b> 分钟
            </span>
            {editable && (
              <button className="btn small primary" onClick={() => startPomo(null, settings?.focusDefaultMin || 25)}>
                <Icon name="clock" size={14} /> 开始专注
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="today-grid">
        <section className="card routines-card">
          <div className="card-head">
            <div>
              <h2>每日节律</h2>
              <div className="card-sub">
                {routines?.length ? `今天 ${routines.length} 项` : '今天没有需要打卡的节律'}
              </div>
            </div>
            {editable && (
              <button className="btn small" onClick={openManager}>
                <Icon name="pen" size={13} /> 管理
              </button>
            )}
          </div>
          <div className="routines">
            {(routines || []).map((r) => (
              <RoutineRow
                key={r.id}
                routine={r}
                checkins={checkins || []}
                dateKey={viewDate}
                today={today}
                currentWeek={currentWeek}
                editable={editable}
              />
            ))}
            {routines && routines.length === 0 && (
              <div className="empty-box small">今天没有需要打卡的节律，去「管理」添加或调整。</div>
            )}
          </div>
        </section>

        <section className="card actions-card">
          <div className="card-head">
            <div>
              <h2>行动清单</h2>
              <div className="card-sub">
                {editable ? '快速记下，回车即存' : readonly ? '历史 · 只读' : '未来 · 可提前安排'}
              </div>
            </div>
          </div>

          {!readonly && (
            <>
              <div className="quickadd">
                <span className="qa-plus"><Icon name="plus" size={16} /></span>
                <textarea
                  id="quickadd-input"
                  rows={1}
                  placeholder={editable ? '记一件事，回车保存' : `安排到 ${fmtMDCN(viewDate)}，回车保存`}
                  value={qa}
                  onChange={(e) => setQa(e.target.value)}
                  onKeyDown={onQaKeyDown}
                />
                <span className="qa-kbd"><kbd>↵</kbd></span>
              </div>
              {parsed.tokens.length > 0 && (
                <div className="qa-preview">
                  <span className="qa-parsed">将添加「<b>{parsed.title || '…'}</b>」</span>
                  {parsed.tokens.map(tokenChip)}
                </div>
              )}
              <div className="qa-help">支持 #标签 · @长期任务 · !优先级 · ~预估 · 明天/下周一/3月5日 · /inbox 收集箱</div>
            </>
          )}

          {editable && overdue && overdue.length > 0 && (
            <Group title="逾期" count={overdue.length} danger collapsed={overCollapsed} onToggle={() => setOverCollapsed((v) => !v)}>
              {overdue.map((t) => <TaskRow key={t.id} task={t} viewDate={viewDate} showDate />)}
            </Group>
          )}

          <Group title={dayLabel} count={active.length} collapsed={todayCollapsed} onToggle={() => setTodayCollapsed((v) => !v)}>
            {active.map((t) => (
              <TaskRow key={t.id} task={t} viewDate={viewDate} readonly={readonly} lockToggle={lockToggle} />
            ))}
            {active.length === 0 && <div className="empty-line">{readonly ? '没有记录' : '都安排好了，去写聚焦或长期任务吧'}</div>}
          </Group>

          {doneTasks && doneTasks.length > 0 && (
            <Group title="已完成" count={doneTasks.length} collapsed={doneCollapsed} onToggle={() => setDoneCollapsed((v) => !v)}>
              {doneTasks.map((t) => <TaskRow key={t.id} task={t} viewDate={viewDate} readonly={readonly} lockToggle={lockToggle} />)}
            </Group>
          )}

          {inbox && inbox.length > 0 && (
            <Group title="收集箱" count={inbox.length} collapsed={inboxCollapsed} onToggle={() => setInboxCollapsed((v) => !v)}>
              {inbox.map((t) => <TaskRow key={t.id} task={t} viewDate={viewDate} readonly={readonly} lockToggle={lockToggle} />)}
            </Group>
          )}
        </section>
      </div>
    </div>
  );
}
