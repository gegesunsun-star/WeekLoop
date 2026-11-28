import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUI } from '../store/ui';
import { Icon } from '../components/Icons';
import {
  daysBetween, fmtMDCN,
} from '../lib/dates';
import {
  liveLongTasks, liveSubTasks, liveTasks, longById, getSubTasks, addLongTask, updateLongTask, deleteLongTask,
  addSubTask, toggleSubTask, updateSubTask, deleteSubTask, unjoinSubtask, addSubtaskToToday, todayKey, restoreTask,
} from '../db/repo';
import { longProgress, subProgress } from '../lib/metrics';
import type { LongTask, SubTask, Task } from '../lib/types';

const STATUS_LABEL: Record<LongTask['status'], string> = { active: '进行中', paused: '已暂停', done: '已完成' };

function Ring({ pct, size = 44, color }: { pct: number; size?: number; color?: string }) {
  const clamped = Math.min(100, Math.max(0, pct));
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - clamped / 100);
  return (
    <svg
      className="ring"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`进度 ${Math.round(clamped)}%`}
    >
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={4} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color || 'var(--accent)'}
        strokeWidth={4}
        strokeLinecap="round"
        strokeDasharray={c.toFixed(1)}
        strokeDashoffset={off.toFixed(1)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" className="ring-text">
        {Math.round(clamped)}%
      </text>
    </svg>
  );
}

export function LongPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const openModal = useUI((s) => s.openModal);
  const today = todayKey();

  const longs = useLiveQuery(() => liveLongTasks(), []) || [];
  const subs = useLiveQuery(() => liveSubTasks(), []) || [];
  const [filter, setFilter] = useState<'all' | LongTask['status']>('all');

  const visible = useMemo(() => {
    const list = filter === 'all' ? longs : longs.filter((l) => l.status === filter);
    return list;
  }, [longs, filter]);

  const counts = useMemo(() => ({
    all: longs.length,
    active: longs.filter((l) => l.status === 'active').length,
    paused: longs.filter((l) => l.status === 'paused').length,
    done: longs.filter((l) => l.status === 'done').length,
  }), [longs]);

  const startAdd = () => {
    openModal({ title: '添加长期任务', body: <NewLongTaskForm /> });
  };

  return (
    <div>
      <div className="page-head">
        <h1>长期任务</h1>
        <button className="btn primary" onClick={startAdd}>
          <Icon name="plus" size={14} /> 添加长期任务
        </button>
      </div>

      <div className="filter-row">
        {(['all', 'active', 'paused', 'done'] as const).map((f) => (
          <button key={f} className={`filter${filter === f ? ' on' : ''}`} onClick={() => setFilter(f)}>
            {f === 'all' ? '全部' : STATUS_LABEL[f]} <span className="count">{counts[f]}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">
          <Icon name="target" size={28} />
          <p>还没有长期任务</p>
          <button className="btn" onClick={startAdd}>添加第一个长期任务</button>
        </div>
      ) : (
        <div className="lt-grid">
          {visible.map((l) => {
            const mySubs = subs.filter((s) => s.longTaskId === l.id);
            const pct = l.progressMode === 'manual' ? (l.manualProgress || 0) : longProgress(l, mySubs);
            const { done, total } = subProgress(l.id, mySubs);
            const daysLeft = l.targetDate ? daysBetween(today, l.targetDate) : null;
            return (
              <button
                key={l.id}
                className={`lt-card${l.status === 'done' ? ' done' : ''}`}
                onClick={() => navigate(`/long/${l.id}`)}
              >
                <div className="lt-top">
                  <span className={`status-chip ${l.status}`}>{STATUS_LABEL[l.status]}</span>
                  {daysLeft !== null && (
                    <span className={`lt-days${daysLeft < 0 ? ' late' : ''}`}>
                      {daysLeft < 0 ? `逾期 ${-daysLeft} 天` : daysLeft === 0 ? '今天截止' : `剩 ${daysLeft} 天`}
                    </span>
                  )}
                </div>
                <h3 className="lt-title">{l.title}</h3>
                {l.description && <p className="lt-desc">{l.description}</p>}
                <div className="lt-progress">
                  <Ring pct={pct} color={l.color} />
                  <div className="lt-subcount">
                    <span className="lt-subnum">{done}/{total}</span>
                    <span className="lt-sublabel">子任务完成</span>
                  </div>
                </div>
                <div className="lt-foot">
                  {l.targetDate ? <span className="lt-date">目标 {fmtMDCN(l.targetDate)}</span> : <span />}
                  <span className="lt-link">查看详情 <Icon name="chev-right" size={12} /></span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {id && <LongDrawer id={id} onClose={() => navigate('/long')} />}
    </div>
  );
}

function NewLongTaskForm() {
  const toast = useUI((s) => s.toast);
  const closeModal = useUI((s) => s.closeModal);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [target, setTarget] = useState('');
  return (
    <div className="drawer-fields">
      <div className="field">
        <div className="field-label">任务名称<em>必填</em></div>
        <input className="field-input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="field">
        <div className="field-label">描述</div>
        <textarea className="field-input" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} />
      </div>
      <div className="field">
        <div className="field-label">目标日期</div>
        <input className="field-input" type="date" value={target} onChange={(e) => setTarget(e.target.value)} />
      </div>
      <button
        className="btn primary block"
        onClick={async () => {
          if (!title.trim()) return;
          const lt = await addLongTask({ title: title.trim(), description: desc, targetDate: target || null });
          if (lt) {
            toast('已添加长期任务');
            closeModal();
            window.location.hash = `#/long/${lt.id}`;
          }
        }}
      >
        创建
      </button>
    </div>
  );
}

function LongDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const toast = useUI((s) => s.toast);
  const openModal = useUI((s) => s.openModal);
  const closeModal = useUI((s) => s.closeModal);
  const today = todayKey();

  const lt = useLiveQuery(() => longById(id), [id]);
  const subs = useLiveQuery(() => getSubTasks(), []) || [];
  const tasks = useLiveQuery(() => liveTasks(), []) || [];
  const mySubs = useMemo(() => subs.filter((s) => s.longTaskId === id && !s.deletedAt), [subs, id]);

  const [newTitle, setNewTitle] = useState('');
  const [newWeight, setNewWeight] = useState(1);
  const [newDue, setNewDue] = useState('');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [motivation, setMotivation] = useState('');
  const [target, setTarget] = useState('');
  const [status, setStatus] = useState<LongTask['status']>('active');
  const [mode, setMode] = useState<LongTask['progressMode']>('auto');
  const [manual, setManual] = useState(0);

  const [loadedId, setLoadedId] = useState('');
  useMemo(() => {
    if (lt && lt.id !== loadedId) {
      setLoadedId(lt.id);
      setTitle(lt.title);
      setDesc(lt.description || '');
      setMotivation(lt.motivation || '');
      setTarget(lt.targetDate || '');
      setStatus(lt.status);
      setMode(lt.progressMode);
      setManual(lt.manualProgress || 0);
    }
  }, [lt, loadedId]);

  if (!lt) {
    return (
      <div className="overlay" onClick={onClose}>
        <div className="drawer" onClick={(e) => e.stopPropagation()}>
          <div className="drawer-head">
            <button className="drawer-crumb" onClick={onClose}><Icon name="chev-left" size={14} /> 长期任务</button>
          </div>
          <div className="empty-box">加载中…</div>
        </div>
      </div>
    );
  }

  const pct = mode === 'manual' ? manual : longProgress(lt, mySubs);
  const { done, total } = subProgress(id, mySubs);

  const delSub = (s: SubTask, linked?: Task) => {
    openModal({
      title: '删除子任务？',
      body: (
        <div className="modal-text">
          {linked
            ? `「${s.title}」已链接到「今天 / 本周」中的行动任务，删除子任务会一并删除该任务，保证两边状态一致。`
            : '删除后将从长期任务中移除，不再计入进度。'}
        </div>
      ),
      confirmLabel: '删除',
      cancelLabel: '取消',
      danger: true,
      onConfirm: async () => {
        const r = await deleteSubTask(s.id);
        toast(r && r.removedTasks ? '已删除子任务与关联行动任务' : '已删除子任务');
      },
    });
  };

  const undoJoin = async (s: SubTask) => {
    const t = await unjoinSubtask(s.id);
    if (!t) {
      toast('这条任务是手动链接的，请在任务菜单里用「取消链接」');
      return;
    }
    toast('已撤销加入，任务已从清单移除', { actionLabel: '撤销', action: () => restoreTask(t.id) });
  };

  const saveField = (patch: Partial<LongTask>) => updateLongTask(id, patch);

  const markDone = () => {
    const unfinished = mySubs.filter((s) => s.status !== 'done').length;
    if (unfinished > 0) {
      openModal({
        title: '标记为完成？',
        body: <p className="modal-hint">还有 {unfinished} 项子任务未完成，标记完成会保留它们。</p>,
        confirmLabel: '标记完成',
        danger: true,
        onConfirm: async () => { await updateLongTask(id, { status: 'done' }); toast('已标记完成 🎉'); closeModal(); onClose(); },
      });
    } else {
      updateLongTask(id, { status: 'done' });
      toast('已标记完成 🎉');
    }
  };

  const del = () => {
    openModal({
      title: '删除这个长期任务？',
      body: <p className="modal-hint">子任务与相关链接会被一并移除，不可恢复。</p>,
      confirmLabel: '删除',
      danger: true,
      onConfirm: async () => { await deleteLongTask(id); toast('已删除长期任务'); closeModal(); onClose(); },
    });
  };

  const addSub = async () => {
    const t = newTitle.trim();
    if (!t) return;
    await addSubTask(id, t, { weight: newWeight || 1, dueDate: newDue || null }, true);
    setNewTitle('');
    setNewWeight(1);
    setNewDue('');
  };

  const joinToday = async (sub: SubTask) => {
    const res = await addSubtaskToToday(id, sub.id);
    if (res?.duplicate) toast('已在今日清单');
    else if (res?.task) toast('已加入今日清单');
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <button className="drawer-crumb" onClick={onClose}><Icon name="chev-left" size={14} /> 长期任务</button>
          <div className="drawer-actions">
            <button className="icon-btn" onClick={del} aria-label="删除"><Icon name="trash" size={15} /></button>
            <button className="icon-btn" onClick={onClose} aria-label="关闭"><Icon name="x" size={15} /></button>
          </div>
        </div>

        <div className="drawer-title-row">
          <input className="drawer-title" value={title} onChange={(e) => { setTitle(e.target.value); saveField({ title: e.target.value }); }} />
          <Ring pct={pct} size={48} color={lt.color} />
        </div>

        <div className="drawer-fields">
          <div className="mini-field">
            <label>状态</label>
            <div className="segmented">
              {(['active', 'paused', 'done'] as const).map((s) => (
                <button key={s} className={`seg-btn${status === s ? ' on' : ''}`} onClick={() => { setStatus(s); saveField({ status: s }); }}>
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          <div className="mini-field">
            <label>目标日期</label>
            <input className="field-input" type="date" value={target} onChange={(e) => { setTarget(e.target.value); saveField({ targetDate: e.target.value || null }); }} />
          </div>
          <div className="mini-field">
            <label>进度方式</label>
            <div className="segmented">
              <button className={`seg-btn${mode === 'auto' ? ' on' : ''}`} onClick={() => { setMode('auto'); saveField({ progressMode: 'auto' }); }}>自动</button>
              <button className={`seg-btn${mode === 'manual' ? ' on' : ''}`} onClick={() => { setMode('manual'); saveField({ progressMode: 'manual' }); }}>手动</button>
            </div>
          </div>
          {mode === 'manual' && (
            <div className="mini-field">
              <label>手动进度 {manual}%</label>
              <input type="range" min={0} max={100} value={manual} onChange={(e) => { const v = Number(e.target.value); setManual(v); saveField({ manualProgress: v }); }} />
            </div>
          )}
          <div className="mini-field">
            <label>描述</label>
            <textarea className="field-input" rows={2} value={desc} onChange={(e) => { setDesc(e.target.value); saveField({ description: e.target.value }); }} />
          </div>
          <div className="mini-field">
            <label>动机</label>
            <textarea className="field-input" rows={2} value={motivation} onChange={(e) => { setMotivation(e.target.value); saveField({ motivation: e.target.value }); }} />
          </div>
        </div>

        <div className="drawer-section">
          <div className="section-head">
            <h4>子任务 <span className="count">{done}/{total}</span></h4>
          </div>
          <div className="sub-list">
            {mySubs.map((s) => {
              const linked = tasks.find((t) => t.subTaskId === s.id);
              return (
                <div key={s.id} className={`sub-row${s.status === 'done' ? ' done' : ''}`}>
                  <button
                    className="s-check"
                    onClick={async () => { await toggleSubTask(s.id); if (s.status !== 'done') toast('完成子任务 ✅'); }}
                    aria-label="切换完成"
                  >
                    {s.status === 'done' && <Icon name="check" size={12} />}
                  </button>
                  <div className="s-main">
                    <input
                      className="s-title"
                      value={s.title}
                      onChange={(e) => updateSubTask(s.id, { title: e.target.value })}
                    />
                    <div className="s-meta">
                      <label>
                        权重
                        <input
                          className="s-num"
                          type="number"
                          min={1}
                          max={99}
                          value={s.weight}
                          onChange={(e) => updateSubTask(s.id, { weight: Math.max(1, Number(e.target.value) || 1) })}
                        />
                      </label>
                      <input
                        className="s-date"
                        type="date"
                        value={s.dueDate || ''}
                        onChange={(e) => updateSubTask(s.id, { dueDate: e.target.value || null })}
                      />
                      {linked && (
                        <span className="s-linkrow">
                          <a className="s-link" href={`#/today/${linked.plannedDate || today}`}>
                            行动清单 · {linked.title} · {linked.status === 'done' ? '已完成' : '待办'}
                          </a>
                        </span>
                      )}
                      {!linked && s.note && <span className="s-note">{s.note}</span>}
                    </div>
                  </div>
                  <div className="s-actions">
                    {linked ? (
                      <>
                        <span className="chip-btn" title="已在行动清单">已在清单</span>
                        {(linked.origin === 'join' || linked.origin === 'auto' || linked.note === '来自长期任务') && (
                          <button
                            className="icon-btn"
                            onClick={() => undoJoin(s)}
                            title="撤销加入今日"
                            aria-label="撤销加入今日"
                          >
                            <Icon name="undo" size={12} />
                          </button>
                        )}
                      </>
                    ) : (
                      <button className="chip-btn" onClick={() => joinToday(s)}>加入今日</button>
                    )}
                    <button className="icon-btn" onClick={() => delSub(s, linked)} aria-label="删除子任务">
                      <Icon name="x" size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="sub-add">
            <input
              className="field-input"
              placeholder="添加子任务，回车保存"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addSub(); }}
            />
            <input
              type="number"
              min={1}
              max={99}
              value={newWeight}
              onChange={(e) => setNewWeight(Number(e.target.value) || 1)}
              title="权重"
              aria-label="权重"
            />
            <input
              type="date"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              title="截止日期"
              aria-label="截止日期"
            />
            <button className="btn" onClick={addSub}><Icon name="plus" size={14} /> 添加</button>
          </div>
        </div>

        <div className="drawer-foot">
          <div className="drawer-foot-note">子任务会自动同步到行动清单</div>
          <div className="foot-btns">
            {lt.status !== 'done' && <button className="btn" onClick={markDone}>标记完成</button>}
            <button className="btn danger" onClick={del}>删除</button>
          </div>
        </div>
      </div>
    </div>
  );
}
