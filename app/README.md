# 周计划 · WeekLoop — 应用

「周计划」的正式实现，基于已审核通过的 PRD v1.6 与原型图。纯本地、不联网；多设备通过「导出/导入」或「局域网同步（P1）」迁移数据。

> v1.6 行为：删除「今天/本周」中已链接长期任务的任务时，长期任务里的对应子任务会一并删除（可撤销恢复）；反过来在长期任务里删除子任务时，已链接的行动任务也会一并删除，三处状态始终一致。
>
> v1.4 行为：在长期任务详情新建子任务时，会自动派生一条关联行动任务（日期取子任务截止日，未设截止日则取今天），因此子任务会立刻出现在「今天」/「本周」对应日期的行动清单里，并与任务保持标题、日期、描述、完成状态双向同步。

## 技术栈

- React 18 + TypeScript（strict）
- Vite 5 + React Router 6（hash 路由）
- Dexie 4（IndexedDB 本地存储）+ dexie-react-hooks（liveQuery）
- Zustand（UI 状态：toast/modal/menu/番茄钟）
- Vitest（单元测试）
- WebRTC DataChannel（局域网点对点同步，手动交换 SDP，无需服务器）
- 样式：从原型移植的 vanilla CSS（设计令牌一致，未用 Tailwind/Radix，作为 PRD 文档化的偏差）

## 目录结构

```
app/
├── index.html
├── package.json / tsconfig*.json / vite.config.ts
├── .toolchain/node        # 重签名的 Node 副本（见「构建注意事项」）
├── dist/                  # 生产构建产物
├── shots/                 # 页面截图
└── src/
    ├── main.tsx           # bootstrap：repo.init() → 渲染
    ├── App.tsx            # HashRouter + 侧栏 + 主题 + 快捷键 + 弹层 + 时间导航
    ├── styles.css         # 设计系统（与原型一致）
    ├── lib/
    │   ├── types.ts       # 实体类型（Task/Routine/LongTask/SubTask/…）
    │   ├── dates.ts       # ISO 周日历工具（UTC 归一化，避免 DST）
    │   ├── parse.ts       # 自然语言任务解析（#标签 @长期 !优先级 ~预估 日期）
    │   ├── metrics.ts     # 纯函数：完成率/节律/专注/长期进度/周指标
    │   ├── seed.ts        # 演示种子数据
    │   └── *.test.ts      # Vitest 单元测试
    ├── db/
    │   ├── db.ts          # Dexie schema（version 2：新增 devices/conflicts/syncStamps）
    │   └── repo.ts        # 全部异步查询 + 变更（周物化/冻结/链接/番茄/复盘/导出导入）
    ├── sync/
    │   ├── hlc.ts         # Hybrid Logical Clock（序列化/比较/推进）
    │   ├── merge.ts       # 按实体字段级 LWW 合并 + 冲突检测
    │   ├── engine.ts      # 变更打点（Dexie hook）+ 设备/冲突 + 快照合并
    │   └── transport.ts   # WebRTC DataChannel 手动 SDP 配对
    ├── store/ui.ts        # zustand UI store
    ├── components/        # Icons/Modal/Menu/Toasts/PomodoroPanel/TaskRow/RoutineManager
    └── pages/             # Today/Week/Long/Settings
```

## 运行

```bash
# 开发（热更新）
export PATH="$(pwd)/.toolchain:$PATH"
./.toolchain/node "$PNPM" run dev

# 生产构建
./.toolchain/node "$PNPM" run build

# 单元测试
./.toolchain/node "$PNPM" run test
```

其中 `PNPM=/Users/george/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/pnpm/bin/pnpm.mjs`。

构建产物在 `dist/`，用任意静态服务器打开即可（本地离线可用）：

```bash
python3 -m http.server 8766 -d dist
# 打开 http://127.0.0.1:8766/index.html
```

## 构建注意事项（macOS 代码签名）

本机无全局 node。DSH 运行时自带的 Node（v24.21.0）开启了 macOS **hardened runtime**（Team ID `NAN929V4UM`），无法 `dlopen` Rollup 4 等第三方原生模块（报 `different Team IDs`）。

解决：复制一份 Node 并用 ad-hoc 签名去掉 hardened runtime（不改动原运行时）：

```bash
mkdir -p .toolchain
cp /Users/george/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node .toolchain/node
codesign --force --sign - .toolchain/node
```

此后构建/测试统一使用 `./.toolchain/node`，并把 `.toolchain` 加入 `PATH`（`tsc`/`vite`/`vitest` 的 shebang 需要 `node` 在 PATH 上）。这是环境层面的代码签名问题，不是代码问题。

## 局域网同步（P1）

两台设备在同一局域网内，通过 WebRTC DataChannel 点对点同步全部数据（`iceServers: []`，不经过任何 STUN/服务器）：

1. **A 机**：设置 → 局域网同步 → 「1 · 生成本机配对码」，复制。
2. **B 机**：把 A 机的配对码粘贴到文本框 → 「2 · 接受对方配对码」，得到「返回码」并复制。
3. **A 机**：把返回码粘贴到第二个文本框 → 「3 · 完成配对」。

同步机制：每个实体写入时经 Dexie `creating/updating/deleting` hook 打上 **HLC（混合逻辑时钟）** 时间戳（`syncStamps` 表）；两端合并按「HLC 较新者胜」（LWW），同一逻辑时刻且内容不同的并发编辑记为冲突（设置页可「采用本地 / 采用远端」）；删除用墓碑（`deleted` 标记）。数据始终留在本机，仅在你主动配对时点对点传输。

## 测试

`pnpm run test`（Vitest）覆盖：ISO 周日历边界（跨年周）、任务解析规则、完成率/逾期、加权长期进度、周物化与冻结、番茄聚焦、导出导入迁移、HLC 排序、同步合并（LWW/墓碑/冲突）、TaskRow 组件、子任务权重/日期编辑、优先级标签独立显示。当前 **103 passed**（7 个文件：dates 12 / metrics 14 / parse 11 / repo 46 / hlc 6 / merge 9 / TaskRow 5）。

页面功能验证：通过 headless Chrome（CDP）逐页渲染检查（今天/本周/长期/设置），无 `NaN/undefined/[object Object]` 等异常；截图见 `shots/`。
