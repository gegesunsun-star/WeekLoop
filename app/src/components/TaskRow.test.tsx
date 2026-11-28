import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { TaskRow } from './TaskRow';
import { reset, addTask, taskById } from '../db/repo';

beforeEach(async () => {
  await reset();
});

describe('TaskRow（AC-A05 / AC-A11 / AC-T06 / AC-T07）', () => {
  it('AC-A05 勾选完成任务', async () => {
    const t = await addTask({ title: '测试任务', plannedDate: '2026-11-23' });
    render(<TaskRow task={t!} viewDate="2026-11-23" />);
    await userEvent.click(screen.getByRole('button', { name: '标记完成' }));
    await waitFor(async () => {
      expect((await taskById(t!.id))!.status).toBe('done');
    });
  });

  it('AC-A11 任务描述预览', async () => {
    const t = await addTask({ title: '测试任务', note: '补充说明文字' });
    render(<TaskRow task={t!} viewDate="2026-11-23" />);
    expect(screen.getByText('补充说明文字')).toBeInTheDocument();
  });

  it('AC-T06 昨天（readonly）勾选禁用且无菜单', async () => {
    const t = await addTask({ title: '昨天的任务' });
    render(<TaskRow task={t!} viewDate="2026-11-22" readonly />);
    expect(screen.getByRole('button', { name: '标记完成' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: '任务设置' })).toBeNull();
    expect(screen.queryByRole('button', { name: '开始番茄' })).toBeNull();
  });

  it('AC-T07 明天（lockToggle）勾选锁定但可设置', async () => {
    const t = await addTask({ title: '明天的任务', plannedDate: '2026-11-24' });
    render(<TaskRow task={t!} viewDate="2026-11-24" lockToggle />);
    expect(screen.getByRole('button', { name: '标记完成' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '任务设置' })).toBeInTheDocument();
  });

  it('优先级单独设置时标签可见（无需预估时间）', async () => {
    const t = await addTask({ title: '只有优先级的任务', priority: 1 });
    render(<TaskRow task={t!} viewDate="2026-11-23" />);
    expect(screen.getByText('高')).toBeInTheDocument();
  });
});
