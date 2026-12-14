<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/brand/icon-dark.svg">
    <img src=".github/brand/icon-light.svg" width="56" height="56" alt="">
  </picture><br>
  Frankie Goal
</h1>

<p align="center"><b>Stop talking. Lock it in—break goals into chapters, then face today's card.</b></p>

<p align="center">别光想了，把目标拍板下来——拆成章节与原子步骤，每天只盯眼前这一张清单。</p>

<p align="center">
  <a href="https://frankie-goal.vercel.app">Open app / 打开应用</a> ·
  <a href="https://github.com/SonghaiFan/frankie-goal/releases/latest">Download macOS / 下载桌面端</a> ·
  <a href="docs/guide.md">Guide / 指南</a> ·
  <a href="https://github.com/SonghaiFan/frankie-goal/issues">Issues</a>
</p>

<p align="center">
  <img src="docs/readme/assets/hero-preview.png" width="880" alt="Frankie Goal — macOS desktop Today board with half-length Red Paddle Coach and mobile welcome screen">
</p>

## What it does / 核心体验

- **Chapters, not endless lists / 分章推进，而非堆砌清单**：Talk out a goal with the Red Paddle Coach to break it into 3–6 chapters with clear pass criteria. Only the current chapter expands into atomic steps (≤ 1 hour); later chapters stay locked until you pass inspection.
- **Today board & 5-minute kickoffs / 今日看板与 5 分钟起步**：Each scheduled goal feeds today's list automatically—unfinished one-offs carry forward, recurring drills keep their own schedule, and every task starts with a 5-minute kickoff timer.
- **Local AI subscriptions + 4-tool CRUD MCP / 本机订阅 AI 与轻量化 MCP**：On macOS Desktop or local dev, connect **Claude Code**, **OpenAI Codex**, or **Gemini Antigravity** directly to the coach via the built-in 4-tool MCP server (`read`, `create`, `update`, `delete`). Whenever the coach updates your plan, the app steps back to half-length mode, switches to the affected board, unfolds the changed chapter, and highlights the update.
- **Online Web (BYOK) & Bilingual / 网页端自带 Key 与中英双语**：Use the hosted web app with your own OpenRouter API key (`sk-or-v1-...`)—stored strictly in browser `localStorage`, never written to workspace files or exports. Switch between **English** and **中文** anytime, or work manually with zero API key.

<p align="center">
  <img src="docs/readme/assets/preview-workspace.png" width="880" alt="Frankie Goal — Chapter Path breakdown and Local AI / OpenRouter BYOK settings panel">
</p>

## Download & Run / 下载与运行

### 1. macOS Desktop App (Tauri 2 · Apple-Notarized) / 桌面端下载（已通过苹果公证）

Download the latest Apple-notarized Apple Silicon `.dmg` from [GitHub Releases](https://github.com/SonghaiFan/frankie-goal/releases/latest) and drag **Frankie Goal** into `Applications`—signed with Developer ID and notarized by Apple so macOS Gatekeeper opens it directly with no workaround. The desktop bundle embeds the local runtime and MCP server so you can use your existing **Claude Code**, **Codex**, or **Gemini** CLI subscriptions directly—open **Settings → Setup guide** for 3-step onboarding and a 1-click connection test.

从 [GitHub Releases](https://github.com/SonghaiFan/frankie-goal/releases/latest) 下载最新已通过 **Apple 公证（Notarized Developer ID）** 的 Apple Silicon `.dmg`，拖入「应用程序」即可直接打开，无需手动解除 Gatekeeper 拦截。桌面端内置本地服务与 MCP，可直接复用本机 **Claude Code**、**Codex** 或 **Gemini** 订阅——在右上角「设置 → 配置引导」里可一键复制安装命令并测试连通性。

### 2. Web Version (BYOK) / 网页端在线使用

Open [frankie-goal.vercel.app](https://frankie-goal.vercel.app). Click the top-right **Settings** pill → **Built-in API** and paste your own [OpenRouter API key](https://openrouter.ai/keys) to enable AI coaching online (the key stays in your browser's `localStorage` only). Manual goal tracking, chapters, today's list, and JSON conversation export/import work without any key.

打开 [frankie-goal.vercel.app](https://frankie-goal.vercel.app)，点右上角「设置 → 内置 API」填入自己的 [OpenRouter API Key](https://openrouter.ai/keys) 即可在线启用 AI 教练（密钥仅存当前浏览器 `localStorage`，不落盘也不导出）。不填 Key 也可完整使用手动拆解、每日看板与 JSON 备份。

### 3. Run Locally / 本地开发运行

Requires **Node.js 22.18+** (or 24+) and npm. Building the desktop app additionally requires Rust and Xcode Command Line Tools.

需要 **Node.js 22.18+**（或 24+）与 npm；如需打包桌面端，还需安装 Rust 与 Xcode 命令行工具。

```sh
git clone https://github.com/SonghaiFan/frankie-goal.git
cd frankie-goal
npm ci
cp .env.example .env.local   # optional: server-side OPENROUTER_API_KEY
npm run dev
```

Open `http://localhost:3000`. Run `npm run desktop:dev` to launch the Tauri 2 desktop window against the local server.

启动后打开 `http://localhost:3000`；运行 `npm run desktop:dev` 可直接启动 Tauri 2 桌面端窗口。

## Architecture & Structure / 技术栈与目录结构

Built with **Next.js 15** (App Router), **React 18**, **TypeScript**, **Tailwind CSS**, **Zustand**, **Tauri 2**, and a standalone **MCP** server (`mcp/server.mts`).

采用 **Next.js 15**（App Router）、**React 18**、**TypeScript**、**Tailwind CSS**、**Zustand**、**Tauri 2** 与独立的 **MCP** 服务（`mcp/server.mts`）构建。

- `src/app/` — App Router pages (`/`, `/plan`) and API routes (`api/goals`, `api/goal-coach`, `api/chapter`, `api/split`, `api/focus`, `api/local-agent`, `api/workspace`).
- `src/components/` — Workspace & coach UI (`CoachWidget`, `GoalIntake`, `TodayBoard`, `ChapterPath`, `AiSettingsButton`, `AppNavigation`, `WorkspaceSync`, `History`).
- `src/features/goals/` — Goal types, streaming OpenRouter client (`X-OpenRouter-Key` + env fallback), and prompt builders.
- `src/lib/` — Scheduling engine (`days.ts`, `scheduler.ts`), bilingual dictionary (`i18n.ts`), post-mutation reveal hook (`mutation-hook.ts`), local workspace sync (`workspace-file.ts`), and Zustand store (`store.ts`).
- `mcp/server.mts` — Lightweight 4-tool CRUD MCP server (`read`, `create`, `update`, `delete`) over `plan`, `chapter`, `step`, and `task`.
- `src-tauri/` — Tauri 2 macOS desktop shell, standalone Next.js sidecar launcher, and Apple Icon Composer `Assets.car`.
- `tests/` & `docs/` — 48 Node native TypeScript unit tests, [project guide](docs/guide.md), [planning model](docs/planning-model.md), and [branding notes](docs/branding.md).

## Commands / 常用命令

| Command / 命令 | Description / 说明 |
| --- | --- |
| `npm run dev` | Start Next.js dev server at `http://localhost:3000` / 启动本地开发服务 |
| `npm run desktop:dev` | Run the Tauri 2 desktop app in development / 启动 Tauri 2 桌面端开发模式 |
| `npm run desktop:build` | Build standalone server + macOS `.app` and `.dmg` / 打包 macOS 桌面端安装包 |
| `npm run desktop:notarize` | Sign with Developer ID, Apple-notarize, and staple `.app` & `.dmg` / 签名、苹果公证并装订安装包 |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) / 执行类型检查 |
| `npm test` | Run all 48 unit tests with Node native test runner / 运行全部单元测试 |
| `npm run build` | Build production Next.js standalone bundle / 构建 Next.js 生产版本 |
| `npm run icons:sync` | Regenerate web, PWA, GitHub & Tauri icons from master vector / 同步全平台品牌图标 |

## Contributing & License / 参与贡献与许可

1. Fork this repository and create a branch from `main`.
2. Verify changes with `npm run typecheck`, `npm test`, and `npm run build`.
3. Open a pull request describing the change and verification steps.

Original code is licensed under the [MIT License](LICENSE). Third-party assets retain their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

<!-- series-footer:start -->

<p align="center">
<a href="https://github.com/SonghaiFan/frankie-dictionary"><picture data-monochrome="frankie-dictionary"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-dictionary-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-dictionary.png" width="32" height="32" alt="Blue Dictionary" title="Blue Dictionary" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-mbti"><picture data-monochrome="frankie-mbti"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-mbti-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-mbti.png" width="32" height="32" alt="Frankie MBTI" title="Frankie MBTI" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-cards"><picture data-monochrome="frankie-cards"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-cards-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-cards.png" width="32" height="32" alt="Frankie Cards" title="Frankie Cards" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-onitama"><picture data-monochrome="frankie-onitama"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-onitama-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-onitama.png" width="32" height="32" alt="Frankie Onitama" title="Frankie Onitama" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-owspace-api"><picture data-monochrome="frankie-owspace-api"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-owspace-api-badge-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-owspace-api-badge.png" width="32" height="32" alt="OWSPACE Archive" title="OWSPACE Archive · API" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-poker"><picture data-monochrome="frankie-poker"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-poker-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-poker.png" width="32" height="32" alt="Frankie Poker" title="Frankie Poker" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-werewolf"><picture data-monochrome="frankie-werewolf"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-werewolf-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-werewolf.png" width="32" height="32" alt="Werewolf Local" title="Werewolf Local" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-guitar"><picture data-monochrome="frankie-guitar"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-guitar-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-guitar.png" width="32" height="32" alt="Frankie Guitar" title="Frankie Guitar" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-generative-art"><picture data-monochrome="frankie-generative-art"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-generative-art-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-generative-art.png" width="32" height="32" alt="Frankie Generative Art Gallery" title="Frankie Generative Art Gallery" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-brain"><picture data-monochrome="frankie-brain"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-brain-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-brain.png" width="32" height="32" alt="Frankie Brain" title="Frankie Brain" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-stocks"><picture data-monochrome="frankie-stocks"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-stocks-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-stocks.png" width="32" height="32" alt="Frankie Stocks" title="Frankie Stocks" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-tarot-api"><picture data-monochrome="frankie-tarot-api"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-tarot-api-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-tarot-api.png" width="32" height="32" alt="Frankie Tarot API" title="Frankie Tarot · API" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-goal"><picture data-monochrome="frankie-goal"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-goal-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-goal.png" width="32" height="32" alt="Frankie Goal" title="Frankie Goal" /></picture></a>
</p>

<p align="center"><sub>Frankie series · Made by <a href="https://github.com/SonghaiFan">Songhai Fan</a></sub></p>

<!-- series-footer:end -->

<p align="right"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/brand/signature-dark.svg"><img src=".github/brand/signature-light.svg" width="90" alt="Frankie"></picture></p>
