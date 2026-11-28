// UI state: toasts, modals, menus, pomodoro session. Settings are read from Dexie.
import { create } from 'zustand';
import type { ReactNode } from 'react';
import { uid } from '../lib/dates';
import type { Settings } from '../lib/types';
import { getSettings } from '../db/repo';

export interface Toast {
  id: string;
  message: string;
  actionLabel?: string;
  action?: () => void;
}

export interface ModalState {
  title?: string;
  body: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm?: () => boolean | void | Promise<boolean | void>;
  onCancel?: () => void;
}

export interface MenuState {
  x: number;
  y: number;
  items: { label: string; icon?: string; danger?: boolean; action: () => void }[];
}

export interface PomoState {
  taskId: string | null;
  plannedMin: number;
  startedAt: string;
  endsAt: string;
  running: boolean;
}

export interface PomoDone {
  message: string;
  actualMin: number;
}

interface UIStore {
  settings: Settings | null;
  toasts: Toast[];
  modal: ModalState | null;
  menu: MenuState | null;
  pomo: PomoState | null;
  pomoDone: PomoDone | null;

  loadSettings: () => Promise<void>;
  setSettings: (s: Settings) => void;
  toast: (message: string, opts?: { actionLabel?: string; action?: () => void }) => void;
  dismissToast: (id: string) => void;
  openModal: (m: ModalState) => void;
  closeModal: () => void;
  openMenu: (m: MenuState) => void;
  closeMenu: () => void;
  startPomo: (taskId: string | null, minutes: number) => void;
  clearPomo: () => void;
  setPomoDone: (d: PomoDone | null) => void;
}

export const useUI = create<UIStore>((set) => ({
  settings: null,
  toasts: [],
  modal: null,
  menu: null,
  pomo: null,
  pomoDone: null,

  loadSettings: async () => {
    const s = await getSettings();
    set({ settings: s });
  },
  setSettings: (s) => set({ settings: s }),

  toast: (message, opts) => {
    const id = uid('toast');
    // 同一时间只保留一条 toast（新的替换旧的），避免连续操作时多条提示重叠遮挡
    set({ toasts: [{ id, message, actionLabel: opts?.actionLabel, action: opts?.action }] });
    setTimeout(() => {
      set((st) => ({ toasts: st.toasts.filter((t) => t.id === id) }));
    }, 5000);
  },
  dismissToast: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),

  openModal: (m) => set({ modal: m }),
  closeModal: () => set({ modal: null }),

  openMenu: (m) => set({ menu: m }),
  closeMenu: () => set({ menu: null }),

  startPomo: (taskId, minutes) => {
    const startedAt = new Date().toISOString();
    const endsAt = new Date(Date.now() + minutes * 60000).toISOString();
    set({ pomo: { taskId, plannedMin: minutes, startedAt, endsAt, running: true } });
  },
  clearPomo: () => set({ pomo: null }),
  setPomoDone: (d) => set({ pomoDone: d }),
}));
