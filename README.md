<h1 align="center"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/brand/icon-dark.svg"><img src=".github/brand/icon-light.svg" width="56" height="56" alt=""></picture><br>Frankie Goal</h1>

<p align="center"><b>Break what you want to do into actions, then make room to start each day.</b></p>

<p align="center">把想做的事拆成行动，再为每天留出可以开始的时间。</p>

<p align="center"><a href="https://songhaifan.github.io/frankie-goal/">Introduction / 项目介绍</a> · <a href="https://frankie-goal.vercel.app">Open app / 打开应用</a> · <a href="https://github.com/SonghaiFan/frankie-goal/issues">Issues</a></p>

<p align="center"><img src="docs/readme/assets/current-mobile.png" width="320" alt="Frankie Goal — actual application interface"></p>

## Quick Start / 本地运行

Requires Node.js 22.18+ or Node.js 24+ (for native TypeScript test execution). Manual goal management, daily planning, and JSON backups work without an API key; AI decomposition uses server-side OpenRouter credentials.

需要 Node.js 22.18+ 或 Node.js 24+（用于原生 TypeScript 测试运行）。手动目标管理、每日规划与 JSON 备份无需 API key；启用 AI 拆解与规划需配置服务端 OpenRouter 凭据。

```sh
git clone https://github.com/SonghaiFan/frankie-goal.git
cd frankie-goal
npm ci
cp .env.example .env.local
npm run dev
```

Environment variables from `.env.example`: `OPENROUTER_API_KEY` (optional, server-side only) and `OPENROUTER_MODEL` (defaults to `google/gemini-3.1-pro-preview`, must support structured outputs). Open `http://localhost:3000`.

`.env.example` 中的环境变量：`OPENROUTER_API_KEY`（可选，仅服务端使用）与 `OPENROUTER_MODEL`（默认 `google/gemini-3.1-pro-preview`，需支持结构化输出）。启动后打开 `http://localhost:3000`。

## Architecture & Structure / 技术栈与目录结构

Built with Next.js (App Router), React, TypeScript, Tailwind CSS, Radix UI, Zustand, React Flow, Recharts, Framer Motion, and MDXEditor.

采用 Next.js（App Router）、React、TypeScript、Tailwind CSS、Radix UI、Zustand、React Flow、Recharts、Framer Motion 与 MDXEditor 构建。

- `src/app/` — App Router pages (`/`, `/plan`) and server API routes (`api/goals`, `api/daily-plan`, `api/datasets`).<br>`src/app/` — App Router 页面与服务端 API 路由（目标拆解、每日规划、数据集）。
- `src/components/` — Core workspace components (`DailyPlanBuilder`, `TimeBlockView`, `NextAction`, `ScheduledTasks`, `DataControls`) and `ui/` primitives.<br>`src/components/` — 核心工作区组件与 `ui/` 基础组件。
- `src/features/` & `src/hooks/` — Feature-level modules and custom React hooks.<br>`src/features/` 与 `src/hooks/` — 业务功能模块与自定义 Hooks。
- `src/lib/` & `src/types/` — Planning logic, JSON backup/migration utilities, OpenRouter integration, and shared TypeScript types.<br>`src/lib/` 与 `src/types/` — 规划算法、JSON 备份与迁移逻辑、OpenRouter 调用与类型定义。
- `tests/` & `docs/` — Node TypeScript unit tests (`daily-plan`, `next-action`, `goal-data`, `block-identity`, `openrouter`), [project guide](docs/guide.md), and `site/` Pages generator.<br>`tests/` 与 `docs/` — Node TypeScript 单元测试、[项目指南](docs/guide.md)与 `site/` 介绍页生成脚本。

## Development & Testing / 开发与测试

| Command / 命令 | Script / 实际脚本 | Description / 说明 |
| --- | --- | --- |
| `npm run dev` | `next dev` | Start Next.js development server at `http://localhost:3000` / 启动本地开发服务器 |
| `npm run typecheck` | `tsc --noEmit` | Run TypeScript type checking / 执行 TypeScript 类型检查 |
| `npm test` | `node --experimental-strip-types --test tests/*.test.ts` | Run unit tests with Node native test runner / 使用 Node 原生测试运行器执行单元测试 |
| `npm run build` | `next build` | Build the production Next.js application / 构建生产版本 |
| `npm start` | `next start` | Serve the production build locally / 启动生产服务 |

## Contributing / 参与贡献

1. Fork this repository and create a branch from `main`.<br>Fork 本仓库并从 `main` 创建开发分支。
2. Verify changes with `npm run typecheck`, `npm test`, and `npm run build`.<br>提交前运行 `npm run typecheck`、`npm test` 与 `npm run build` 验证。
3. Open a pull request describing the change, data migration impact (if any), and verification steps.<br>发起 Pull Request，说明改动内容、数据迁移影响（如有）与验证步骤。

## License / 许可证

Original code is licensed under the [MIT License](LICENSE). Third-party assets retain their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

原创代码采用 [MIT 许可证](LICENSE)。第三方素材保留各自许可，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

---

<!-- series-footer:start -->

<p align="center">
<a href="https://github.com/SonghaiFan/frankie-dictionary"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-dictionary.svg" width="32" height="32" alt="Blue Dictionary" title="Blue Dictionary" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-mbti"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-mbti.svg" width="32" height="32" alt="Frankie MBTI" title="Frankie MBTI" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-cards"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-cards.svg" width="32" height="32" alt="Frankie Cards" title="Frankie Cards" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-onitama"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-onitama.svg" width="32" height="32" alt="Frankie Onitama" title="Frankie Onitama" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-tarot"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-tarot.svg" width="32" height="32" alt="Frankie Tarot" title="Frankie Tarot" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-owspace-api"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-owspace-api-badge.svg" width="32" height="32" alt="OWSPACE Archive" title="OWSPACE Archive · API" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-poker"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-poker.svg" width="32" height="32" alt="Frankie Poker" title="Frankie Poker" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-werewolf"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-werewolf.svg" width="32" height="32" alt="Werewolf Local" title="Werewolf Local" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-guitar"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-guitar.svg" width="32" height="32" alt="Frankie Guitar" title="Frankie Guitar" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-generative-art"><picture data-monochrome="frankie-generative-art"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-generative-art-dark.svg"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-generative-art.svg" width="32" height="32" alt="Frankie Generative Art Gallery" title="Frankie Generative Art Gallery" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-brain"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-brain.svg" width="32" height="32" alt="Frankie Brain" title="Frankie Brain" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-list"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-list.svg" width="32" height="32" alt="Frank’s Life List" title="Frank’s Life List" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-stocks"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-stocks.svg" width="32" height="32" alt="Frankie Stocks" title="Frankie Stocks" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-tarot-api"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-tarot-api.svg" width="32" height="32" alt="Frankie Tarot API" title="Frankie Tarot · API" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-goal"><picture data-monochrome="frankie-goal"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-goal-dark.svg"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-goal.svg" width="32" height="32" alt="Frankie Goal" title="Frankie Goal" /></picture></a>
</p>

<p align="center"><sub>Frankie series · Made by <a href="https://github.com/SonghaiFan">Songhai Fan</a></sub></p>

<!-- series-footer:end -->

<p align="right"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/brand/signature-dark.svg"><img src=".github/brand/signature-light.svg" width="90" alt="Frankie"></picture></p>
