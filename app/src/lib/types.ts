// Domain entity types (PRD §9.2). Dates are UTC-normalized "YYYY-MM-DD" strings.

export type TaskStatus = 'todo' | 'doing' | 'done' | 'cancelled';

export interface Task {
  id: string;
  title: string;
  note: string;
  status: TaskStatus;
  plannedDate: string | null;
  priority: number; // 1 = highest, 0 = none (sorts last)
  tags: string[];
  estimateMin: number;
  longTaskId: string | null;
  subTaskId: string | null;
  /** 任务来源：join=加入今日, auto=新建子任务自动派生, link=今天页链接 */
  origin?: 'join' | 'auto' | 'link';
  sortKey: string;
  createdAt: string;
  completedAt: string | null;
  deletedAt: string | null;
}

export type RoutineSchedule =
  | { type: 'daily' }
  | { type: 'weekly'; days: number[] } // ISO weekday 1–7
  | { type: 'timesPerWeek'; times: number };

export interface Routine {
  id: string;
  title: string;
  icon: string;
  schedule: RoutineSchedule;
  timeSlot: 'morning' | 'afternoon' | 'evening' | 'anytime';
  startDate: string | null;
  endDate: string | null;
  sortKey: string;
  archivedAt: string | null;
}

export interface Checkin {
  id: string;
  routineId: string;
  date: string;
  status: 'done' | 'skipped';
  createdAt: string;
}

export type LongTaskStatus = 'active' | 'paused' | 'done';

export interface LongTask {
  id: string;
  title: string;
  description: string;
  motivation: string;
  startDate: string | null;
  targetDate: string | null;
  status: LongTaskStatus;
  progressMode: 'auto' | 'manual';
  manualProgress: number;
  color: string;
  createdAt: string;
  deletedAt: string | null;
}

export interface SubTask {
  id: string;
  longTaskId: string;
  title: string;
  status: TaskStatus;
  dueDate: string | null;
  weight: number;
  sortKey: string;
  completedAt: string | null;
  deletedAt: string | null;
  note: string;
  linkCreated: boolean;
}

export interface DayLog {
  date: string;
  focusText: string;
  note: string;
}

export interface WeekReview {
  q1: string;
  q2: string;
  q3: string;
  q4: string;
  blockers: string[];
  rating: number;
  reviewedAt: string | null;
}

export interface WeekRecord {
  weekKey: string;
  planText: string;
  planSourceWeek: string | null;
  planFrozenAt: string;
  planState: 'frozen' | 'none';
  reviewStatus: 'none' | 'draft' | 'done';
  review: WeekReview;
  nextPlanText: string;
  sealed: boolean;
}

export interface FocusSession {
  id: string;
  date: string;
  taskId: string | null;
  routineId: string | null;
  startedAt: string;
  endedAt: string;
  plannedMin: number;
  actualMin: number;
  status: 'completed';
  createdAt: string;
}

export interface Settings {
  theme: 'auto' | 'light' | 'dark';
  font: 'sm' | 'md' | 'lg';
  motion: boolean;
  userName: string;
  prompts: string[];
  focusDefaultMin: number;
  focusSound: boolean;
}

export interface WeekMetrics {
  weekKey: string;
  start: string;
  end: string;
  total: number;
  done: number;
  rate: number | null;
  overdue: number;
  routineRate: number | null;
  routineDone: number;
  routineTarget: number;
  routineExpected: number;
  routineSkipped: number;
  focusMinutes: number;
  focusCount: number;
  reviewStreak: number;
  perDay: { key: string; count: number; planned: number }[];
  advanced: number;
  isCurrent: boolean;
  isPast: boolean;
  isFuture: boolean;
}
