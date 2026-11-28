import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUI } from '../store/ui';
import { Icon } from '../components/Icons';
import { TaskRow } from '../components/TaskRow';
import {
  weekKeyAdd, weekDays, weekNumber, weekYear, fmtRange, fmtMDCN,
  weekdayCN, fmtMD,
} from '../lib/dates';
import {
  computeWeekMetrics, tasksInWeek, weekRecord, ensureWeek, saveReview, completeReview,
  reopenReview, saveNextPlan, addTask, todayKey, currentWeekKey,
} from '../db/repo';
import type { WeekRecord } from '../lib/types';

const BLOCKERS = ['时间', '精力', '外部阻塞', '计划过大'];
const QUESTIONS = [
  { key: 'q1' as const, label: '这周做成了什么？', required: true },
  { key: 'q2' as const, label: '卡在哪里？' },
  { key: 'q3' as const, label: '学到了什么？' },
  { key: 'q4' as const, label: '下周要改的一件事', required: true },
];

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="star-row">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} className={`star${n <= value ? ' on' : ''}`} onClick={() => onChange(n)} aria-label={`${n} 星`}>
          <Icon name="star" size={18} />
        </button>
      ))}
    </div>
  );
}

export function WeekPage() {
  const { wk: param } = useParams();
  const navigate = useNavigate();
  const toast = useUI((s) => s.toast);
  const today = todayKey();
  const currentWeek = currentWeekKey();

  const wk = useMemo(() => {
    if (param && /^\d{4}-W\d{1,2}$/.test(param)) return param;
    return currentWeek;
  }, [param, currentWeek]);

  useEffect(() => {
    ensureWeek(currentWeek);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const metrics = useLiveQuery(() => computeWeekMetrics(wk), [wk]);
  const tasks = useLiveQuery(() => tasksInWeek(wk), [wk]);
  const rec = useLiveQuery(() => weekRecord(wk), [wk]);

  const days = weekDays(wk);
  const isPast = wk < currentWeek;
  const sealed = !!(rec && rec.sealed && wk < currentWeek);

  // review local form state
  const [q1, setQ1] = useState('');
  const [q2, setQ2] = useState('');
  const [q3, setQ3] = useState('');
  const [q4, setQ4] = useState('');
  const [blockers, setBlockers] = useState<string[]>([]);
  const [rating, setRating] = useState(0);
  const [nextPlan, setNextPlan] = useState('');

  useEffect(() => {
    if (!rec) return;
    setQ1(rec.review.q1 || '');
    setQ2(rec.review.q2 || '');
    setQ3(rec.review.q3 || '');
    setQ4(rec.review.q4 || '');
    setBlockers(rec.review.blockers || []);
    setRating(rec.review.rating || 0);
    setNextPlan(rec.nextPlanText || '');
  }, [rec?.weekKey, rec?.reviewStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveReviewField = (patch: Partial<WeekRecord['review']>) => {
    saveReview(wk, patch);
  };

  const toggleBlocker = (b: string) => {
    const next = blockers.includes(b) ? blockers.filter((x) => x !== b) : [...blockers, b];
    setBlockers(next);
    saveReviewField({ blockers: next });
  };

  const submitReview = async () => {
    const res = await completeReview(wk);
    if (res.ok) toast('复盘完成 🎉');
    else if (res.reason === 'q1') toast('请先填写「做成了什么」');
    else if (res.reason === 'q4') toast('请先填写「下周要改的一件事」');
    else toast('复盘未完成');
  };

  const reopen = async () => {
    await reopenReview(wk);
    toast('已重新打开复盘');
  };

  const commitNextPlan = (text: string) => {
    setNextPlan(text);
    saveNextPlan(wk, text);
  };

  const maxDay = metrics?.perDay.reduce((m, d) => Math.max(m, d.planned), 0) || 1;

  const tiles = metrics
    ? [
        { label: '完成率', value: metrics.rate === null ? '—' : `${metrics.rate}%`, accent: true, sub: `${metrics.done}/${metrics.total} 项` },
        { label: '完成数', value: String(metrics.done), sub: `共 ${metrics.total} 项` },
        { label: '逾期', value: String(metrics.overdue), sub: metrics.overdue > 0 ? '需处理' : '无逾期' },
        { label: '节律达成', value: metrics.routineRate === null ? '—' : `${metrics.routineRate}%`, sub: `${metrics.routineDone}/${metrics.routineExpected} 应做` },
        { label: '专注时长', value: `${metrics.focusMinutes}m`, sub: `${metrics.focusCount} 个番茄` },
        { label: '连续复盘', value: `${metrics.reviewStreak} 周`, sub: metrics.reviewStreak > 0 ? '保持' : '本周开始' },
      ]
    : [];

  return (
    <div>
      <div className="week-head">
        <div className="week-nav">
          <button className="icon-btn round" onClick={() => navigate(`/week/${weekKeyAdd(wk, -1)}`)} aria-label="上一周">
            <Icon name="chev-left" size={16} />
          </button>
          <div className="week-title">
            <h1>
              {weekYear(wk)} 第{weekNumber(wk)}周
              {rec?.reviewStatus === 'done' && <span className="badge done">已复盘</span>}
            </h1>
            <p>{fmtRange(wk)}</p>
          </div>
          <button className="icon-btn round" onClick={() => navigate(`/week/${weekKeyAdd(wk, 1)}`)} aria-label="下一周">
            <Icon name="chev-right" size={16} />
          </button>
        </div>
        <div className="week-tools">
          {wk !== currentWeek && (
            <button className="btn" onClick={() => navigate('/week')}>回到本周</button>
          )}
        </div>
      </div>

      <section className="card deck">
        <div className="deck-grid">
          {tiles.map((t) => (
            <div key={t.label} className={`tile${t.accent ? ' accent' : ''}`}>
              <div className="tile-label">{t.label}</div>
              <div className="tile-value">{t.value}</div>
              <div className="tile-sub">{t.sub}</div>
            </div>
          ))}
        </div>
        <div className="chart-wrap">
          <div className="chart-head">
            <span className="chart-title">本周节奏</span>
            <span className="chart-legend"><i /> 安排 <b /> 完成</span>
          </div>
          <div className="chart">
            {days.map((d, i) => {
              const pd = metrics?.perDay[i];
              const h = maxDay > 0 ? Math.max(10, (pd?.planned || 0) / maxDay * 66) : 10;
              const fillPct = pd && pd.planned > 0 ? (pd.count / pd.planned) * 100 : 0;
              return (
                <div key={d} className="bar-col">
                  <span className="bar-n">{pd?.count || 0}/{pd?.planned || 0}</span>
                  <span className="bar-track" style={{ height: h }}>
                    <span className={`bar-fill${fillPct === 0 ? ' empty' : ''}`} style={{ height: `${fillPct}%` }} />
                  </span>
                  <span className="bar-label">{weekdayCN(d).replace('周', '')}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="week-board">
        <div className="week-scroll-hint">横向滑动查看周日 <Icon name="chev-right" size={12} /></div>
        <div className="week-cols">
          {days.map((d) => {
            const dayTasks = (tasks || []).filter((t) => t.plannedDate === d);
            const isToday = d === today;
            return (
              <div key={d} className={`day-col${d < today ? ' is-past' : ''}${isToday ? ' is-today' : ''}`}>
                <div className="col-head">
                  <span className="col-dow">{weekdayCN(d)}</span>
                  <span className="col-date">{fmtMD(d)}</span>
                  <span className="col-count">{dayTasks.length}</span>
                </div>
                <div className="col-tasks">
                  {dayTasks.map((t) => (
                    <TaskRow key={t.id} task={t} viewDate={d} compact showDate={false} readonly={isPast} />
                  ))}
                  {dayTasks.length === 0 && <div className="col-empty">暂无</div>}
                </div>
                {!isPast && (
                  <WeekColumnAdd onAdded={(title) => addTask({ title, plannedDate: d })} />
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="sediment">
        <section className="card plan-card">
          <div className="card-head">
            <h2>本周计划</h2>
            <span className="locked"><Icon name="lock" size={12} /> 来自上周「下周计划」</span>
          </div>
          {rec?.planText ? (
            <ol className="plan-list">
              {rec.planText.split('\n').filter(Boolean).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          ) : (
            <div className="empty-box small">上周没有填写「下周计划」，本周从空白开始。</div>
          )}
          {rec?.planSourceWeek && <div className="source">来源：第 {weekNumber(rec.planSourceWeek)} 周</div>}
        </section>

        <section className="card review-card">
          <div className="card-head">
            <h2>本周复盘</h2>
            {rec?.reviewStatus === 'done'
              ? <span className="done-chip">已复盘</span>
              : <span className="draft-chip">{rec?.reviewStatus === 'draft' ? '草稿' : '未开始'}</span>}
          </div>

          {rec?.reviewStatus === 'done' ? (
            <div className="review-done">
              {QUESTIONS.map((q) => (
                <div key={q.key} className="rd-item">
                  <div className="rd-q">{q.label}</div>
                  <p>{rec.review[q.key] || '—'}</p>
                </div>
              ))}
              {rec.review.blockers.length > 0 && (
                <div className="rd-item">
                  <div className="rd-q">遇到的阻塞</div>
                  <div className="blocker-tags">
                    {rec.review.blockers.map((b) => <span key={b} className="blocker on">{b}</span>)}
                  </div>
                </div>
              )}
              {rec.review.rating > 0 && (
                <div className="rd-item">
                  <div className="rd-q">本周打分</div>
                  <Stars value={rec.review.rating} onChange={() => {}} />
                </div>
              )}
              <div className="review-foot">
                <span className="muted">{rec.review.reviewedAt ? `复盘于 ${fmtMDCN(rec.review.reviewedAt.slice(0, 10))}` : ''}</span>
                <button className="btn" onClick={reopen}>重新打开</button>
              </div>
            </div>
          ) : (
            <>
              <div className="field">
                <div className="field-label">这周做成了什么？<em>必填</em></div>
                <textarea className="field-input" rows={2} value={q1} onChange={(e) => { setQ1(e.target.value); saveReviewField({ q1: e.target.value }); }} />
              </div>
              <div className="field">
                <div className="field-label">卡在哪里？</div>
                <textarea className="field-input" rows={2} value={q2} onChange={(e) => { setQ2(e.target.value); saveReviewField({ q2: e.target.value }); }} />
              </div>
              <div className="field">
                <div className="field-label">学到了什么？</div>
                <textarea className="field-input" rows={2} value={q3} onChange={(e) => { setQ3(e.target.value); saveReviewField({ q3: e.target.value }); }} />
              </div>
              <div className="field">
                <div className="field-label">下周要改的一件事<em>必填</em></div>
                <textarea className="field-input" rows={2} value={q4} onChange={(e) => { setQ4(e.target.value); saveReviewField({ q4: e.target.value }); }} />
              </div>
              <div className="blocker-row">
                {BLOCKERS.map((b) => (
                  <button key={b} className={`blocker${blockers.includes(b) ? ' on' : ''}`} onClick={() => toggleBlocker(b)}>
                    {b}
                  </button>
                ))}
              </div>
              <div className="review-foot">
                <div className="rating-line">
                  <span className="muted">本周打分</span>
                  <Stars value={rating} onChange={(n) => { setRating(n); saveReviewField({ rating: n }); }} />
                </div>
                <button className="btn primary" onClick={submitReview}>完成复盘</button>
              </div>
            </>
          )}
        </section>
      </div>

      <section className={`card next-card${sealed ? ' sealed' : ''}`}>
        <div className="card-head">
          <h2>下周计划</h2>
          {sealed
            ? <span className="locked"><Icon name="lock" size={12} /> 历史周 · 已锁定</span>
            : <span className="muted">将自动成为下周的「本周计划」</span>}
        </div>
        {sealed ? (
          <div className="sealed-text">
            {(nextPlan || '').split('\n').filter(Boolean).map((line, i) => <p key={i}>{line}</p>)}
            {!(nextPlan || '').trim() && <div className="empty-box small">未填写</div>}
          </div>
        ) : (
          <>
            <textarea
              className="field-input next-input"
              placeholder={'下一周最想推进的三件事，一行一件：\n1. …\n2. …\n3. …'}
              value={nextPlan}
              onChange={(e) => commitNextPlan(e.target.value)}
            />
            <div className="next-foot">
              <div className="next-actions">
                <span className="counter">{nextPlan.split('\n').filter(Boolean).length} 行</span>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function WeekColumnAdd({ onAdded }: { onAdded: (title: string) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  if (!open) {
    return (
      <button className="col-add" onClick={() => setOpen(true)}>
        <Icon name="plus" size={12} /> 添加
      </button>
    );
  }
  return (
    <div className="col-composer">
      <input
        autoFocus
        value={title}
        placeholder="回车添加"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && title.trim()) { onAdded(title.trim()); setTitle(''); setOpen(false); }
          if (e.key === 'Escape') { setTitle(''); setOpen(false); }
        }}
        onBlur={() => { if (!title.trim()) setOpen(false); }}
      />
    </div>
  );
}
