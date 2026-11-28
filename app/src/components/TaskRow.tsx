import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUI } from '../store/ui';
import { Icon, type IconName } from './Icons';
import { keyAdd, weekStartOfKey, fmtMD, humanDay } from '../lib/dates';
import type { Task, SubTask } from '../lib/types';
import {
  updateTask, deleteTask, toggleTask, unlinkTask, restoreTask, getLongTasks, getSubTasks,
  longById, subTaskById, addSubTask, getSettings, todayKey, currentWeekKey,
} from '../db/repo';

interface TaskRowProps {
  task: Task;
  viewDate: string;
  readonly?: boolean;
  lockToggle?: boolean;
  compact?: boolean;
  showDate?: boolean;
}

const PRIORITY: Record<number, { label: string; chip: string }> = {
  1: { label: '高', chip: 'prio' },
  2: { label: '中', chip: 'prio' },
  3: { label: '低', chip: '' },
};

export function TaskRow({ task, viewDate, readonly, lockToggle, compact, showDate }: TaskRowProps) {
  const toast = useUI((s) => s.toast);
  const openModal = useUI((s) => s.openModal);
  const closeModal = useUI((s) => s.closeModal);
  const startPomo = useUI((s) => s.startPomo);
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; anchorTop: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const linkedSub = useLiveQuery(
    () => (task.subTaskId ? subTaskById(task.subTaskId) : Promise.resolve(undefined)),
    [task.subTaskId],
  );

  const done = task.status === 'done';
  const cancelled = task.status === 'cancelled';
  const overdue = !done && !cancelled && !!task.plannedDate && task.plannedDate < viewDate;

  const closeMenu = () => setMenu(null);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) closeMenu();
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [menu]);

  // 菜单渲染后测量实际高度，底部放不下时翻转到按钮上方，避免被视口裁切
  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const h = menuRef.current.offsetHeight;
    const w = menuRef.current.offsetWidth;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let x = menu.x;
    let y = menu.y;
    if (x + w > vw - 8) x = Math.max(8, vw - w - 8);
    if (y + h > vh - 8) {
      y = menu.anchorTop - h - 4;
      if (y < 8) y = 8;
    }
    if (x !== menu.x || y !== menu.y) setMenu({ ...menu, x, y });
  }, [menu]);

  const toggle = async () => {
    if (readonly || lockToggle) return;
    await toggleTask(task.id);
  };

  const commitTitle = async (title: string) => {
    setEditing(false);
    const t = String(title || '').trim();
    if (t && t !== task.title) await updateTask(task.id, { title: t });
  };

  const setPriority = (p: number) => {
    closeMenu();
    updateTask(task.id, { priority: p });
  };
  const setEstimate = (m: number) => {
    closeMenu();
    updateTask(task.id, { estimateMin: m });
  };
  const reschedule = (date: string | null, label: string) => {
    closeMenu();
    updateTask(task.id, { plannedDate: date });
    if (date) toast(`已改期到 ${label}`);
    else toast('已移入收集箱');
  };

  const openNote = () => {
    closeMenu();
    let text = task.note || '';
    openModal({
      title: '补充描述',
      body: (
        <>
          <textarea
            className="field-input note-input"
            maxLength={500}
            placeholder="补充说明、标准、注意事项……（≤500 字，不计入统计）"
            defaultValue={text}
            onChange={(e) => (text = e.target.value)}
          />
          <div className="modal-hint">保存后，与关联的长期任务子任务同步。</div>
        </>
      ),
      confirmLabel: '保存',
      cancelLabel: '取消',
      onConfirm: async () => { await updateTask(task.id, { note: text }); },
    });
  };

  const startPomodoro = () => {
    closeMenu();
    getSettings().then((s) => startPomo(task.id, s.focusDefaultMin || 25));
  };

  const openLink = () => {
    closeMenu();
    pickLongTask();
  };

  const pickLongTask = () => {
    const lts = getLongTasks();
    lts.then((list) => {
      const active = list.filter((l) => !l.deletedAt && l.status !== 'done');
      openModal({
        title: '链接到哪个长期任务？',
        body: (
          <div className="pick-list">
            {active.map((l) => (
              <button key={l.id} className="pick-item" onClick={() => pickSubtask(l.id)}>
                <span className="lt-dot" style={{ background: l.color || '#2f6b5a' }} />
                <span className="pick-main">{l.title}</span>
              </button>
            ))}
            {active.length === 0 && <div className="empty-line">还没有进行中的长期任务，先到「长期任务」页创建。</div>}
          </div>
        ),
        cancelLabel: '取消',
      });
    });
  };

  const pickSubtask = (ltId: string) => {
    Promise.all([getSubTasks(), longById(ltId)]).then(([subs, lt]) => {
      const list = subs.filter((s) => s.longTaskId === ltId && !s.deletedAt);
      openModal({
        title: `选择子任务 · ${lt?.title || ''}`,
        body: (
          <div className="pick-list">
            {list.map((s) => (
              <button key={s.id} className="pick-item" onClick={() => linkExisting(ltId, s)}>
                <span className="pick-check">
                  <Icon name="check" size={12} />
                </span>
                <span className="pick-main">{s.title}</span>
                {s.dueDate && <span className="chip soft">{fmtMD(s.dueDate)}</span>}
              </button>
            ))}
            <button className="pick-item new" onClick={() => linkNew(ltId)}>
              <Icon name="plus" size={14} /> 新建子任务
            </button>
          </div>
        ),
        cancelLabel: '取消',
      });
    });
  };

  const linkExisting = async (ltId: string, s: SubTask) => {
    // link task to existing subtask; task wins for date + note (kept in sync thereafter)
    await updateTask(task.id, {
      longTaskId: ltId,
      subTaskId: s.id,
      plannedDate: task.plannedDate,
      note: task.note || s.note,
    });
    closeModal();
    toast('已链接到长期任务，任务保留在行动清单');
  };

  const linkNew = async (ltId: string) => {
    const s = await addSubTask(ltId, task.title, {
      dueDate: task.plannedDate || null,
      note: task.note || '',
      linkCreated: true,
    });
    if (!s) return;
    await updateTask(task.id, { longTaskId: ltId, subTaskId: s.id, plannedDate: s.dueDate || task.plannedDate, origin: 'link' });
    closeModal();
    toast('已新建子任务并链接，任务保留在行动清单');
  };

  const unlink = async () => {
    closeMenu();
    const linked = linkedSub && !linkedSub.deletedAt && linkedSub.linkCreated;
    if (linked) {
      openModal({
        title: '取消长期任务链接？',
        body: (
          <div className="modal-text">
            此任务由「链接长期任务 → 新建子任务」创建，取消链接将同时删除长期任务中的对应子任务。
          </div>
        ),
        confirmLabel: '取消链接并删除',
        cancelLabel: '保留链接',
        danger: true,
        onConfirm: async () => {
          const r = await unlinkTask(task.id);
          toast(r?.removedSubtask ? '已取消链接并删除自动创建的子任务' : '已取消链接');
        },
      });
    } else {
      await unlinkTask(task.id);
      toast('已取消链接，任务与子任务都保留');
    }
  };

  const remove = () => {
    closeMenu();
    openModal({
      title: '删除这个任务？',
      body: (
        <div className="modal-text">
          {task.subTaskId
            ? '这是长期任务的关联行动任务，删除后长期任务中的对应子任务也会一并删除。'
            : '删除后将从行动清单中移除。'}
        </div>
      ),
      confirmLabel: '删除',
      cancelLabel: '取消',
      danger: true,
      onConfirm: async () => {
        await deleteTask(task.id);
        toast(task.subTaskId ? '已删除任务与对应子任务' : '已删除任务', {
          actionLabel: '撤销',
          action: () => restoreTask(task.id),
        });
      },
    });
  };

  const openTaskMenu = (e: React.MouseEvent) => {
    if (readonly) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenu({
      x: Math.max(8, Math.min(r.right - 244, window.innerWidth - 244 - 8)),
      y: r.bottom + 4,
      anchorTop: r.top,
    });
  };

  const today = todayKey();
  const tomorrow = keyAdd(today, 1);
  const nextWeek = keyAdd(weekStartOfKey(currentWeekKey()), 7);

  const menuItems: { label: string; icon?: IconName; danger?: boolean; action: () => void }[] = [
    { label: '补充描述', icon: 'pen', action: openNote },
    { label: `开始番茄（${task.estimateMin || 25} 分钟）`, icon: 'clock', action: startPomodoro },
    ...(task.longTaskId
      ? [{ label: '取消长期任务链接', icon: 'link' as IconName, action: unlink }]
      : [{ label: '链接长期任务', icon: 'link' as IconName, action: openLink }]),
    { label: '删除', icon: 'trash', danger: true, action: remove },
  ];

  return (
    <div className={`task${done ? ' done' : ''}${overdue ? ' overdue' : ''}${compact ? ' compact' : ''}`}>
      <button
        className={`t-check${(readonly || lockToggle) && !done ? ' is-locked' : ''}`}
        onClick={toggle}
        disabled={(readonly || lockToggle) && !done}
        aria-label={done ? '标记未完成' : '标记完成'}
      >
        {(readonly || lockToggle) && !done ? <Icon name="lock" size={11} /> : done ? <Icon name="check" size={12} /> : null}
      </button>
      <div className="t-body">
        {editing ? (
          <input
            className="t-edit-input"
            defaultValue={task.title}
            autoFocus
            onBlur={(e) => commitTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle((e.target as HTMLInputElement).value);
              if (e.key === 'Escape') setEditing(false);
            }}
          />
        ) : (
          <div className="t-title" onDoubleClick={() => !readonly && setEditing(true)}>
            {task.title}
            {task.status === 'doing' && <span className="doing-dot" />}
          </div>
        )}
        {task.note && !compact && <div className="t-note">{task.note}</div>}
        {(task.tags.length > 0 || task.estimateMin > 0 || showDate || task.longTaskId || task.priority > 0) && (
          <div className="t-meta">
            {task.longTaskId && (
              <span className="meta-i lt">
                <Icon name="link" size={11} /> 长期
              </span>
            )}
            {task.tags.map((tag) => (
              <span key={tag} className="tag">#{tag}</span>
            ))}
            {task.estimateMin > 0 && (
              <span className="meta-i">
                <Icon name="clock" size={11} /> {task.estimateMin}m
              </span>
            )}
            {PRIORITY[task.priority] && (
              <span className="meta-i">
                <Icon name="flag" size={11} /> {PRIORITY[task.priority].label}
              </span>
            )}
            {showDate && task.plannedDate && (
              <span className={`date-badge${overdue ? ' bad' : ''}`}>
                {humanDay(task.plannedDate, viewDate) || fmtMD(task.plannedDate)}
              </span>
            )}
          </div>
        )}
      </div>
      {!readonly && !compact && (
        <button className="t-pomo" onClick={startPomodoro} aria-label="开始番茄" title="开始番茄">
          <Icon name="clock" size={15} />
        </button>
      )}
      {!readonly && (
        <button className="t-more" onClick={openTaskMenu} aria-label="任务设置">
          <Icon name="more" size={16} />
        </button>
      )}

      {menu && (
        <div
          ref={menuRef}
          className="menu-pop in"
          style={{ left: menu.x, top: menu.y, zIndex: 95 }}
        >
          <div className="menu-head">改期</div>
          <div className="menu-quick">
            <button onClick={() => reschedule(today, '今天')}>今天</button>
            <button onClick={() => reschedule(tomorrow, '明天')}>明天</button>
            <button onClick={() => reschedule(nextWeek, '下周')}>下周</button>
            <button onClick={() => reschedule(null, '收集箱')}>收集箱</button>
          </div>
          <input
            type="date"
            className="menu-date"
            value={task.plannedDate || today}
            onChange={(e) => reschedule(e.target.value || null, fmtMD(e.target.value))}
          />
          <div className="menu-sep" />
          <div className="menu-head">优先级</div>
          <div className="menu-quick">
            <button onClick={() => setPriority(1)}>高</button>
            <button onClick={() => setPriority(2)}>中</button>
            <button onClick={() => setPriority(3)}>低</button>
            <button onClick={() => setPriority(0)}>无</button>
          </div>
          <div className="menu-sep" />
          <div className="menu-head">预估</div>
          <div className="menu-quick">
            <button onClick={() => setEstimate(15)}>15m</button>
            <button onClick={() => setEstimate(30)}>30m</button>
            <button onClick={() => setEstimate(60)}>1h</button>
            <button onClick={() => setEstimate(120)}>2h</button>
          </div>
          <div className="menu-sep" />
          {menuItems.map((it, i) => (
            <button key={i} className={`menu-item${it.danger ? ' danger' : ''}`} onClick={it.action}>
              {it.icon && <Icon name={it.icon} size={15} />}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
