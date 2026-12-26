<div align="center">

# dsh-codex-sync

**面向 DeepSeek Harness (`^0.3.0-rc.2`) 的 Codex ↔ DSH 桥接插件：3-Tab Codex→DSH 会话迁移、Sidebar Sections、Skills 实时挂载、MCP 自动镜像，以及安全的增量同步与回滚。**

<p align="center">
  <a href="README.md"><b>English</b></a> •
  <a href="README.zh-CN.md"><b>简体中文</b></a>
</p>

[![Version](https://img.shields.io/badge/version-1.8.4-2f80ed?style=flat-square)](package.json)
[![DSH](https://img.shields.io/badge/DSH-%5E0.3.0--rc.2-6c5ce7?style=flat-square)](package.json)
[![Node](https://img.shields.io/badge/Node.js-%3E%3D22.5-339933?style=flat-square&logo=node.js&logoColor=white)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

</div>

> **Fork 说明** — 本仓库是 [LaurentSocrates/dsh-codex-sync](https://github.com/LaurentSocrates/dsh-codex-sync)（**v1.8.4**），fork 自 [Walvez/dsh-codex-sync](https://github.com/Walvez/dsh-codex-sync)（MIT 协议，原始版权与致谢保留在 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)）。当前版本面向 **DSH `0.3.0-rc.2`**（`engines.dsh: ^0.3.0-rc.2`，`engines.node: >=22.5`），通过 **Git 自定义插件索引** 分发，**未发布 npm 包**。

---

## 安装方式

当前 fork 未发布到 npm，请通过 DSH 的自定义插件索引安装：

1. 打开 **DSH → Plugins**，开启 **Custom plugin indexes**。
2. 进入 **Plugins → Discover → Add index source**。
3. 填入仓库地址：
   ```text
   https://github.com/LaurentSocrates/dsh-codex-sync
   ```
   （索引 raw 地址：`https://raw.githubusercontent.com/LaurentSocrates/dsh-codex-sync/main/index.json`）
4. 搜索 **Codex Sync**，选择 **1.8.4** 并点击 **Install**。

安装完成后，在 **Plugins → Codex Sync** 配置卡片中即可打开导入管理器、执行回滚/完全清空以及切换各项同步开关。

> **入口变更说明**：旧版工作区标题栏的 `Sync` 按钮已移除。导入、清理、回滚与功能开关统一收敛在 **Plugins → Codex Sync** 配置卡片；同步后的分组展示在侧边栏 **Sidebar Sections**（与 Workspaces 平行）。

---

## 1.8.4 核心功能

### 1. 3-Tab 导入管理器（项目 / 分区 / 单独会话）
- **项目（Projects）**：按项目聚合 Codex 会话，并按 primary root 绑定对应的 DSH Workspace。
- **分区（Sections）**：读取 Codex 0.17x 的 `~/.codex/.codex-global-state.sqlite` 中的 `sidebar-custom-sections-v3`，同时支持 `codex:thread:*` 与 `codex:project:*` 两类 `itemKeys`（含 legacy 映射）；无新版 state 时自动回退到 `state_N.sqlite` 的旧 `thread_sections`。空 section 同样会记录快照。
- **单独会话（Standalone）**：无归属项目的会话归入「单独会话」Tab 下的虚拟「未归类」分组，不修改原始 `cwd`。

### 2. 会话预览与懒加载
- 列表展示 `threads.name` 标题、清洗后的首条消息、模型、tokens、消息数与更新时间。
- 展开会话行时通过 `/dsh-codex-sync/session-detail` 懒加载最近 3 轮对话（单文件上限 64MB）。

### 3. 会话过滤（子代理、侧线程、归档）
- **子代理（`parent_thread_id`）**：默认跳过；可通过 `/import-codex --include-subagents` 或工具参数 `includeSubagents: true` 显式包含。
- **attached / forked 侧线程（`attached_thread` / `forked_from_id` / `attached_thread_parent_id`）**：默认跳过；可通过 `/import-codex --include-attached-threads` 或工具参数 `includeAttachedThreads: true` 显式包含。
- **归档会话**：默认跳过；可在「单独会话」Tab 中开启「包含归档」开关，或使用 `/import-codex --include-archived` / 工具参数 `includeArchived: true`。

### 4. 项目/会话两级忽略名单
- 支持在项目级和会话级点击 `✗` 忽略，持久化保存在 `~/.dsh/codex-sync-ignore.json`。
- 同时作用于 UI 导入管理器与 Agent 工具 `codex_sync_import`（除非显式传入 `includeIgnored: true`）。
- 执行「回滚上次导入」或「完全清空」时均会保留忽略名单（仅在调用 `codex_sync_reset` 且显式传入 `clearIgnore: true` 时清空）。

### 5. Sidebar Sections 侧边栏分区
- 与 **Workspaces** 平行展示在侧边栏中。
- 默认只显示已导入会话，支持一键切换为「全部」。
- 支持分区折叠、组内拖拽排序（保存在浏览器本地）、导入标记 `⇄`。
- 字体与行高对齐 DSH 原生样式（`14px/20px`，`32px` 行高）。

### 6. 增量同步与状态持久化
- 已有会话按 ID 幂等更新：仅追加新轮次并刷新标题，不产生重复会话。
- `~/.dsh/codex-sync-syncstate.json` 持久化记录项目的 merge/create 工作区决策、section 快照、每次 run 的 `importedIds` / `updatedIds` 以及每个会话的导入 baseline。
- 保留启动自动增量导入（`autoImport`）。

### 7. 独立的「回滚上次导入」与「完全清空」
插件配置卡片将清理操作拆为两个明确按钮（执行后均不会自动弹出导入选择器）：
- **回滚上次导入**：只删除最近一次 run 的 `importedIds`（增量更新过的 `updatedIds` 保留）。若最近一次无新增、已回滚或无 run 记录，提示「无可回滚」，不会回翻更早的 run。
- **完全清空**：以 `scope: "all"` 清除所有导入的 `codex-*` 会话、项目决策、section 快照、run 历史与插件创建的 workspace 记录；保留 DSH 原生会话、忽略名单元数据与 Codex 源数据。
- **两者的共同保护机制**：
  - 按实际删除结果报告 `removed` 与失败列表 `failedIds`。
  - 遇到正在运行的 **live 会话** 会自动跳过，并提示关闭会话或重启 DSH 后重试。
  - 真正已在 **DSH 续聊** 的会话（按每会话 import baseline 判定，不再使用易误判的消息签名）会自动保留最新版本并列入 `keptContinued`。

### 8. 内置 Agent 工具
`main`（`1.8.4`）已注册 5 个 Agent 工具：
- `codex_sync_compat` — 只读兼容诊断（DSH 版本、Codex state schema 警告、表/线程计数、依赖服务可用性）。
- `codex_sync_preview` — 无写入预览 Codex 项目、分区、会话数、工作区冲突与警告。
- `codex_sync_import` — 按 `projectIds`、`projectNames` 或 `ids` 导入，支持工作区冲突确认（`confirmMergeProjects` / `noMerge`）与过滤参数（`includeSubagents`、`includeAttachedThreads`、`includeArchived`、`includeIgnored`、`dryRun`）。
- `codex_sync_reset` — 清理已导入的 `codex-*` 会话（`scope: "sessions" | "all"`，可选 `clearIgnore`，需 `confirm: true`）。
- `codex_sync_rollback` — 按 `runId`、`projectId` 或 `rawId` 回滚新导入会话（需 `confirm: true`）。

> **关于导出工具的说明**：`codex_sync_export*` 系列工具**不在** `main`（`1.8.4`）中；增强版 DSH→Codex 导出位于 `feat/dsh-to-codex` 分支，尚未合并/发布。

### 9. 兼容检查与诊断
- 自动发现最高版本的 `~/.codex/state_N.sqlite`。
- 对照 [package.json](package.json) 中的 `codexCompat` 声明校验 `projects`、`project_roots`、`threads`、`thread_sections` 表及字段。
- 通过 `/dsh-codex-sync/compat`、`codex_sync_compat` 以及 **Plugins → Codex Sync** 配置卡片实时提示 schema 警告。

### 10. 保留的原版能力
- **Skills 实时挂载**：将 `~/.codex/skills/*/SKILL.md` 注册为 DSH 原生技能（`enableSkills`），修改文件后无需重启即可生效。
- **MCP 自动镜像**：监听 `~/.codex/config.toml`，将 `[mcp_servers.*]` 镜像到 DSH（`mcpMirror`，支持 `mcpMirrorDeny` / `mcpMirrorOnly` / `mcpMirrorSilent`）。
- **指令与配置注入**：将 `instructions.md` / `AGENTS.md`（`enableInstructions`）与 `config.toml` 模型配置摘要（`enableConfig`）注入系统提示词。
- **会话日志修复**：`/repair-sessions --fix` 扫描并原地修复历史会话的重放损伤（保留 `.bak` 备份）。
- **基础 DSH→Codex 导出**：保留 `/export-codex` 基础导出（写出独立副本，不覆盖原 Codex 会话；增强版在 `feat/dsh-to-codex` 分支待验证）。

---

## 适用于哪些日常流程

| 日常场景 | 操作方式 | 实际行为与保护机制 |
|---|---|---|
| **初始化导入** | 打开 **Plugins → Codex Sync** 进入 3-Tab 导入管理器，或让 Agent 先调 `codex_sync_preview` 再调 `codex_sync_import` | 按 primary root 绑定项目与 DSH Workspace、保存 Codex 分区快照、导入所选会话，并在 `codex-sync-syncstate.json` 记录每会话 baseline。 |
| **增量导入** | 再次打开导入管理器勾选导入、执行 `/import-codex` 或开启 `autoImport` | 已有 `codex-*` 会话按 ID 幂等追加新轮次并刷新标题；新会话写入本次 run 的 `importedIds`。 |
| **回滚上次导入** | 在 **Plugins → Codex Sync** 点击「回滚上次导入」（或调用 `codex_sync_rollback`） | 仅删除最近一次 run 的 `importedIds`，`updatedIds` 保留；无新增/已回滚/无记录时提示「无可回滚」，不回翻更早 run。live 会话自动跳过，DSH 续聊会话自动保留（`keptContinued`）。 |
| **全量清空** | 在 **Plugins → Codex Sync** 点击「完全清空」（或调用 `codex_sync_reset` 并设 `scope: "all"`） | 清除全部导入的 `codex-*` 会话、项目决策、分区快照、run 历史及插件创建的 workspace 记录；保留 DSH 原生会话、`codex-sync-ignore.json`、Codex 源数据及 DSH 续聊会话（`keptContinued`）；live 会话自动跳过并提示关闭/重启后重试。 |

**日常过滤与忽略说明：**
- **忽略名单（`✗`）**：被忽略的项目或会话在后续导入与 `codex_sync_import` 中均自动跳过，且在「完全清空」后依然保留，免去重复勾选。
- **归档会话**：默认隐藏以保持列表简洁；需要找回旧会话时，在「单独会话」Tab 打开「包含归档」开关，或传 `--include-archived` / `includeArchived: true`。
- **子代理与 attached/forked 侧线程**：默认跳过，避免内部派生的侧线程塞满工作区；确有需要时通过 `--include-subagents` / `--include-attached-threads` 或对应工具参数显式包含。

---

## 常用命令与配置开关

所有功能开关均可在 **Plugins → Codex Sync** 配置卡片中操作，也可在任意 DSH 对话中使用 slash 命令：

| 分类 | 命令 / 配置键 | 说明 |
|---|---|---|
| **导入 / 导出** | `/import-codex [选项]` | 幂等导入 Codex 会话（支持 `--dry-run`、`--list`、`--ids`、`--limit`、`--project`、`--since`、`--include-subagents`、`--include-attached-threads`、`--include-archived`） |
| | `/import-all` | `/import-codex` 的别名 |
| | `/export-codex [--dry-run] [--ids ...]` | 基础版 DSH→Codex 导出 |
| | `/attach-workspaces` | 将已导入会话关联到匹配的 Workspace |
| | `/repair-sessions [--fix]` | 扫描并修复会话日志的重放/seq 损伤 |
| **诊断** | `/mcp-status` | 查看各 MCP 服务器镜像状态（`mounted` / `denied` / `silent` / `failed`） |
| | `/codex-settings` | 查看当前所有同步开关状态（`key=on\|off`） |
| **功能开关** | `enableImport` | 启用导入命令与界面操作 |
| | `autoImport`（`/auto-import on\|off`） | 启动时自动执行增量导入 |
| | `enableSkills`（`/codex-skills`、`/codex-skill`） | 挂载 `~/.codex/skills` 为 DSH 原生技能 |
| | `mcpMirror`（`/codex-mcps`、`/codex-mcp`） | 镜像 `~/.codex/config.toml` 中的 `[mcp_servers.*]` |
| | `enableInstructions` | 注入 `instructions.md` / `AGENTS.md` 到系统提示词 |
| | `enableConfig` | 注入 `config.toml` 模型配置摘要到系统提示词 |

插件配置保存在 `~/.dsh/codex-sync.json`，同步状态保存在 `~/.dsh/codex-sync-syncstate.json`，忽略名单保存在 `~/.dsh/codex-sync-ignore.json`。

---

## 排障：旧版导入会话的 `token meter` / 重放报错

如果在切换模型或压缩较早期（v1.6.0 之前）导入的会话时出现 `token meter` 或 `seq gap` 报错，可在任意 DSH 对话中执行：

```text
/repair-sessions --fix
```

该命令会合并接缝、补齐缺失的 `step/start…step/end` 标记、重映射引用并重新编号 seq，写入前通过 `@deepseek-ai/dsh-token-meter` 校验，并在每个修复文件旁保留 `.bak` 备份。v1.6.0+ 导入的会话默认符合重放规范。

---

## 更多文档

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 插件架构说明
- [docs/compat.md](docs/compat.md) — Codex→DSH 同步项对照表
- [NOTICE](NOTICE) — 上游及第三方 MIT 开源致谢

---

## 开源许可

[MIT License](LICENSE) © 2026 Walvez（上游原作）· 当前 fork 由 [LaurentSocrates](https://github.com/LaurentSocrates/dsh-codex-sync) 维护
