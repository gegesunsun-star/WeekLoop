import { useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Icon } from './components/Icons';
import { Modal } from './components/Modal';
import { Menu } from './components/Menu';
import { Toasts } from './components/Toasts';
import { PomodoroPanel } from './components/PomodoroPanel';
import { TodayPage } from './pages/Today';
import { WeekPage } from './pages/Week';
import { LongPage } from './pages/Long';
import { SettingsPage } from './pages/Settings';
import {
  getSettings, currentWeekKey, todayKey, computeWeekMetrics, overdueList, advanceWeek, resetClock,
} from './db/repo';
import { fmtRange, weekNumber } from './lib/dates';

const NAV = [
  { to: '/today', icon: 'today' as const, label: '今天' },
  { to: '/week', icon: 'week' as const, label: '本周' },
  { to: '/long', icon: 'long' as const, label: '长期任务' },
  { to: '/settings', icon: 'settings' as const, label: '设置' },
];

function Sidebar() {
  const overdue = useLiveQuery(() => overdueList(), []);
  const metrics = useLiveQuery(() => computeWeekMetrics(currentWeekKey()), []);
  const navigate = useNavigate();
  const doneBadge = overdue?.length || 0;

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Icon name="target" size={18} />
        </div>
        <div className="brand-text">
          周计划
          <small>WEEKLOOP</small>
        </div>
      </div>

      <nav className="nav">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            <span className="nav-ico">
              <Icon name={n.icon} size={17} />
            </span>
            <span>{n.label}</span>
            {n.to === '/today' && doneBadge > 0 && <span className="nav-badge bad">{doneBadge}</span>}
          </NavLink>
        ))}
      </nav>

      {metrics && (
        <div className="side-week">
          <div className="side-week-top">
            <span>第 {weekNumber(metrics.weekKey)} 周</span>
            <span className="muted">{fmtRange(metrics.weekKey)}</span>
          </div>
          <div className="bar thin">
            <i style={{ width: `${metrics.rate ?? 0}%` }} />
          </div>
          <div className="side-week-foot">
            <span>完成 {metrics.done}/{metrics.total}</span>
            <span>{metrics.rate === null ? '—' : `${metrics.rate}%`}</span>
          </div>
        </div>
      )}

      <div className="side-foot">
        <div className="demo-box">
          <div className="demo-head">
            <span>
              <Icon name="clock" size={12} /> 时间导航
            </span>
            <span className="demo-date">{todayKey()}</span>
          </div>
          <div className="demo-row">
            <button className="mini-btn" onClick={async () => { await advanceWeek(-1); navigate('/week'); }}>
              上一周
            </button>
            <button className="mini-btn" onClick={async () => { await advanceWeek(1); navigate('/week'); }}>
              下一周
            </button>
            <button className="mini-btn" onClick={async () => { await resetClock(); navigate('/today'); }}>
              回到今天
            </button>
          </div>
          <div className="demo-hint">切换周次查看历史与未来；「回到今天」恢复真实日期。</div>
        </div>
        <div className="side-links">
          <button className="link-btn" onClick={() => navigate('/settings')}>
            数据与设置
          </button>
          <span className="side-ver">v2.3</span>
        </div>
      </div>
    </aside>
  );
}

function Shell() {
  const settings = useLiveQuery(() => getSettings(), []);
  const navigate = useNavigate();

  useEffect(() => {
    if (!settings) return;
    const root = document.documentElement;
    const resolved =
      settings.theme === 'auto'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : settings.theme;
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-font', settings.font);
    root.setAttribute('data-motion', settings.motion ? 'on' : 'off');
  }, [settings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        document.getElementById('quickadd-input')?.focus();
      }
      if (e.key === 'g' || e.key === 'G') {
        const map: Record<string, string> = { t: '/today', w: '/week', l: '/long', s: '/settings' };
        const handler = (ev: KeyboardEvent) => {
          const dest = map[ev.key.toLowerCase()];
          if (dest) navigate(dest);
          window.removeEventListener('keydown', handler);
        };
        window.addEventListener('keydown', handler);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="app">
      <Sidebar />
      <main className="main">
        <Routes>
          <Route path="/" element={<Navigate to="/today" replace />} />
          <Route path="/today" element={<TodayPage />} />
          <Route path="/today/:date" element={<TodayPage />} />
          <Route path="/week" element={<WeekPage />} />
          <Route path="/week/:wk" element={<WeekPage />} />
          <Route path="/long" element={<LongPage />} />
          <Route path="/long/:id" element={<LongPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
      </main>
      <Toasts />
      <Modal />
      <Menu />
      <PomodoroPanel />
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
