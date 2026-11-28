import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUI } from '../store/ui';
import { Icon } from '../components/Icons';
import { getSettings, patchSettings, exportData, importData, reset } from '../db/repo';
import { registerDevice, getDevices, getConflicts, resolveConflict } from '../sync/engine';
import { createOffer, acceptOffer, completeOffer } from '../sync/transport';
import type { Settings } from '../lib/types';

const ENTITY_LABEL: Record<string, string> = {
  task: '任务', routine: '节律', checkin: '打卡', long: '长期任务', sub: '子任务',
  daylog: '日志', week: '周记录', focus: '番茄', settings: '设置',
};

function download(name: string, content: string, type = 'application/json') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function SettingsPage() {
  const toast = useUI((s) => s.toast);
  const openModal = useUI((s) => s.openModal);
  const closeModal = useUI((s) => s.closeModal);
  const settings = useLiveQuery(() => getSettings(), []) || ({} as Settings);
  const fileRef = useRef<HTMLInputElement>(null);
  const [devName, setDevName] = useState('');
  const [localId, setLocalId] = useState('');
  const [sdp, setSdp] = useState('');
  const [answer, setAnswer] = useState('');
  const [log, setLog] = useState('');
  const devices = useLiveQuery(() => getDevices(), []) || [];
  const conflicts = useLiveQuery(() => getConflicts(), []) || [];

  useEffect(() => { registerDevice().then((d) => setLocalId(d.id)); }, []);

  const set = (patch: Partial<Settings>) => patchSettings(patch);

  const saveName = async () => {
    if (!devName.trim()) { toast('请输入本机名称'); return; }
    await registerDevice(devName.trim());
    toast('已保存本机名称');
  };

  const copyText = async (t: string, label: string) => {
    if (!t.trim()) { toast('暂无可复制的内容'); return; }
    try { await navigator.clipboard.writeText(t); toast(`${label}已复制`); }
    catch { toast('复制失败，请手动全选复制'); }
  };

  const startPair = async () => {
    try {
      setLog('正在生成本机配对码…');
      const offer = await createOffer((m) => setLog(m));
      setSdp(offer);
      setLog('本机配对码已生成，复制后发给对方设备');
    } catch (e) { setLog('生成失败：' + String(e)); }
  };

  const acceptPair = async () => {
    if (!sdp.trim()) { toast('请先粘贴对方的配对码'); return; }
    try {
      setLog('正在计算返回码…');
      const ans = await acceptOffer(sdp, (m) => setLog(m));
      setAnswer(ans);
      setLog('返回码已生成，复制后发回对方设备');
    } catch (e) { setLog('接受失败：' + String(e)); }
  };

  const finishPair = async () => {
    if (!answer.trim()) { toast('请先粘贴对方的返回码'); return; }
    try {
      await completeOffer(answer);
      setLog('配对完成，正在同步…');
    } catch (e) { setLog('完成失败：' + String(e)); }
  };

  const doExportJSON = async () => {
    const data = await exportData();
    download(`weekloop-backup-${data.exportedAt.slice(0, 10)}.json`, JSON.stringify(data, null, 2));
    toast('已导出 JSON');
  };

  const doExportMarkdown = async () => {
    const data = await exportData();
    const d = data.data as any;
    const lines: string[] = [`# 周计划备份 · ${data.exportedAt.slice(0, 10)}`, ''];
    lines.push('## 行动任务');
    (d.tasks || []).forEach((t: any) => {
      lines.push(`- [${t.status === 'done' ? 'x' : ' '}] ${t.title}${t.plannedDate ? ` （${t.plannedDate}）` : ''}`);
    });
    lines.push('', '## 长期任务');
    (d.longTasks || []).forEach((l: any) => lines.push(`- ${l.title} [${l.status}]`));
    lines.push('', '## 每日节律');
    (d.routines || []).forEach((r: any) => lines.push(`- ${r.title}`));
    download('weekloop-backup.md', lines.join('\n'), 'text/markdown');
    toast('已导出 Markdown');
  };

  const doExportCSV = async () => {
    const data = await exportData();
    const d = data.data as any;
    const rows = ['title,status,plannedDate,priority,estimateMin,tags'];
    (d.tasks || []).forEach((t: any) => {
      rows.push(`${JSON.stringify(t.title)},${t.status},${t.plannedDate || ''},${t.priority || ''},${t.estimateMin || ''},"${(t.tags || []).join(' ')}"`);
    });
    download('weekloop-tasks.csv', rows.join('\n'), 'text/csv');
    toast('已导出 CSV');
  };

  const doImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const obj = JSON.parse(String(reader.result));
        const res = await importData(obj);
        if (res.ok) toast(`已导入：${res.counts?.tasks || 0} 任务 · ${res.counts?.weeks || 0} 周记录`);
        else toast(res.reason || '导入失败');
      } catch {
        toast('文件格式不正确');
      }
    };
    reader.readAsText(file);
  };

  const doReset = () => {
    openModal({
      title: '清空所有数据？',
      body: <p className="modal-hint">这会删除全部任务、节律与长期任务，并恢复示例数据。此操作不可恢复。</p>,
      confirmLabel: '清空并重置',
      danger: true,
      onConfirm: async () => { await reset(); toast('已重置为示例数据'); closeModal(); },
    });
  };

  return (
    <div>
      <div className="page-head"><h1>设置</h1></div>

      <section className="card settings-card">
        <div className="card-head"><h2>数据</h2><span className="muted">本地 IndexedDB · 不联网</span></div>
        <div className="btn-row">
          <button className="btn" onClick={doExportJSON}><Icon name="download" size={14} /> 导出 JSON</button>
          <button className="btn" onClick={doExportMarkdown}><Icon name="download" size={14} /> 导出 Markdown</button>
          <button className="btn" onClick={doExportCSV}><Icon name="download" size={14} /> 导出 CSV</button>
          <button className="btn" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} /> 导入 JSON</button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }}
          />
        </div>
        <div className="settings-sub"><span>局域网同步</span><span className="muted">P1 · 两台设备需在同一网络</span></div>
        <div className="setting-line" style={{ alignItems: 'flex-end' }}>
          <span className="setting-label">本机名称</span>
          <div style={{ display: 'flex', gap: 8, flex: 1, maxWidth: 320 }}>
            <input className="field-input" value={devName} onChange={(e) => setDevName(e.target.value)} placeholder="例如：我的 MacBook" />
            <button className="btn" onClick={saveName}>保存</button>
          </div>
        </div>
        {devices.length > 0 && (
          <div>
            {devices.map((d) => (
              <div className="backup-row" key={d.id}>
                <span>{d.name}{d.id === localId ? '（本机）' : ''}</span>
                <span className="muted" style={{ marginRight: 'auto' }}>{d.id}</span>
              </div>
            ))}
          </div>
        )}

        <div className="settings-sub"><span>配对</span><span className="muted">在 A、B 两台设备间复制配对码</span></div>
        <div className="btn-row">
          <button className="btn" onClick={startPair}><Icon name="sync" size={14} /> 1 · 生成本机配对码</button>
        </div>
        <textarea className="field-input sdp-field" value={sdp} onChange={(e) => setSdp(e.target.value)} placeholder="本机配对码在此生成；或把对方设备的配对码粘贴到这里" />
        <div className="btn-row">
          <button className="btn" onClick={() => copyText(sdp, '配对码')}><Icon name="download" size={14} /> 复制</button>
          <button className="btn" onClick={acceptPair}>2 · 接受对方配对码</button>
        </div>
        <textarea className="field-input sdp-field" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="返回码在此生成，复制后发回对方设备" />
        <div className="btn-row">
          <button className="btn" onClick={() => copyText(answer, '返回码')}><Icon name="download" size={14} /> 复制返回码</button>
          <button className="btn" onClick={finishPair}>3 · 完成配对</button>
        </div>
        {log && <div className="sync-log">{log}</div>}

        {conflicts.length > 0 && (
          <>
            <div className="settings-sub"><span>同步冲突</span><span className="muted">{conflicts.length} 个</span></div>
            {conflicts.map((c) => (
              <div className="conflict-row" key={c.id}>
                <span className="conflict-label">{ENTITY_LABEL[c.entity] || c.entity} · {c.entityId}</span>
                <div style={{ display: 'flex', gap: 6, flex: 'none' }}>
                  <button className="btn" onClick={() => resolveConflict(c.id, false)}>采用本地</button>
                  <button className="btn" onClick={() => resolveConflict(c.id, true)}>采用远端</button>
                </div>
              </div>
            ))}
          </>
        )}
        <div className="btn-row danger-row">
          <button className="btn danger" onClick={doReset}><Icon name="trash" size={14} /> 清空并重置</button>
        </div>
      </section>

      <section className="card settings-card">
        <div className="card-head"><h2>外观</h2></div>
        <div className="setting-line">
          <span className="setting-label">主题</span>
          <div className="segmented">
            {(['auto', 'light', 'dark'] as const).map((t) => (
              <button key={t} className={`seg-btn${settings.theme === t ? ' on' : ''}`} onClick={() => set({ theme: t })}>
                {t === 'auto' ? '跟随系统' : t === 'light' ? '浅色' : '深色'}
              </button>
            ))}
          </div>
        </div>
        <div className="setting-line">
          <span className="setting-label">字号</span>
          <div className="segmented">
            {(['sm', 'md', 'lg'] as const).map((f) => (
              <button key={f} className={`seg-btn${settings.font === f ? ' on' : ''}`} onClick={() => set({ font: f })}>
                {f === 'sm' ? '小' : f === 'md' ? '中' : '大'}
              </button>
            ))}
          </div>
        </div>
        <div className="setting-line">
          <span className="setting-label">减少动效</span>
          <button className={`switch${settings.motion === false ? ' off' : ' on'}`} onClick={() => set({ motion: settings.motion === false ? true : false })}>
            <span className="switch-knob" />
          </button>
        </div>
      </section>

      <section className="card settings-card">
        <div className="card-head"><h2>专注</h2></div>
        <div className="setting-line">
          <span className="setting-label">默认时长</span>
          <div className="segmented">
            {[15, 25, 45].map((m) => (
              <button key={m} className={`seg-btn${settings.focusDefaultMin === m ? ' on' : ''}`} onClick={() => set({ focusDefaultMin: m })}>
                {m} 分钟
              </button>
            ))}
          </div>
        </div>
        <div className="setting-line">
          <span className="setting-label">结束提示音</span>
          <button className={`switch${settings.focusSound === false ? ' off' : ' on'}`} onClick={() => set({ focusSound: settings.focusSound === false ? true : false })}>
            <span className="switch-knob" />
          </button>
        </div>
      </section>

      <section className="card settings-card">
        <div className="card-head"><h2>快捷键</h2></div>
        <div className="shortcut-grid">
          <div className="sc-row"><kbd>n</kbd><span>快速添加任务</span></div>
          <div className="sc-row"><kbd>/</kbd><span>聚焦输入框</span></div>
          <div className="sc-row"><kbd>g</kbd> 然后 <kbd>t</kbd> / <kbd>w</kbd> / <kbd>l</kbd> / <kbd>s</kbd><span>跳转今天 / 本周 / 长期 / 设置</span></div>
          <div className="sc-row"><kbd>Esc</kbd><span>关闭弹层</span></div>
        </div>
      </section>

      <section className="card settings-card">
        <div className="card-head"><h2>关于</h2></div>
        <div className="about-grid">
          <span className="muted">版本</span><span>周计划 · WeekLoop v2.3</span>
          <span className="muted">数据存储</span><span>本地 IndexedDB（浏览器内）</span>
          <span className="muted">联网</span><span>无需联网，本地运行</span>
          <span className="muted">威胁模型</span><span>单用户本地应用；数据不离开设备。局域网同步仅在你主动配对时，经 WebRTC 点对点传输，不经任何服务器。</span>
        </div>
      </section>
    </div>
  );
}
