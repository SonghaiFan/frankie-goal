<h1 align="center"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/brand/icon-dark.svg"><img src=".github/brand/icon-light.svg" width="56" height="56" alt=""></picture><br>Frankie Goal</h1>

<p align="center"><b>Break what you want to do into actions, then make room to start each day.</b></p>

<p align="center">把想做的事拆成行动，再为每天留出可以开始的时间。</p>

<p align="center"><a href="https://frankie-goal.vercel.app">Open app / 打开应用</a> · <a href="docs/guide.md">Guide / 指南</a> · <a href="https://github.com/SonghaiFan/frankie-goal/issues">Issues</a></p>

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

## Planning a day / 安排今天

Choose work from the current chapter of a goal. Daily items retain their links to the original checkpoints, so progress on today’s list also updates the plan. Unfinished one-off work can carry forward while recurring practice keeps its own schedule.

按每日可用精力，从当前章节选取尚未完成的小步骤。任务记录保存在当前浏览器，可以导出 JSON 备份；需要重新拆解目标时可调用 AI 规划。

[Planning model / 规划模型](docs/planning-model.md)

## Architecture & Structure / 技术栈与目录结构

Built with Next.js (App Router), React, TypeScript, Tailwind CSS, Zustand, date-fns, lucide-react and sonner.

采用 Next.js（App Router）、React、TypeScript、Tailwind CSS、Zustand、date-fns、lucide-react 与 sonner 构建。

- `src/app/` — App Router pages (`/` goals, `/plan` plan) and server API routes (`api/goals`, `api/split`, `api/chapter`).<br>`src/app/` — App Router 页面（目标、计划）与服务端 API 路由（分章拆解、关卡拆分、展开章节）。
- `src/components/` — Core components (`ChapterPath`, `AutoDay`, `StepLayer`, `DayList`, `NextAction`, `History`, `DataControls`) and `ui/` primitives.<br>`src/components/` — 核心组件与 `ui/` 基础组件。
- `src/features/` — Goal types, AI generation and API clients.<br>`src/features/` — 目标类型、AI 生成与接口调用。
- `src/lib/` — Chapters and days, repeat rules, JSON backup validation and the store.<br>`src/lib/` — 章节与每日清单、重复规则、备份校验与数据仓库。
- `tests/` & `docs/` — Node TypeScript unit tests (`days`, `scheduler`, `defaults`, `next-action`, `goal-data`, `openrouter`), [project guide](docs/guide.md), and `site/` Pages generator.<br>`tests/` 与 `docs/` — Node TypeScript 单元测试、[项目指南](docs/guide.md)与 `site/` 介绍页生成脚本。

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
<a href="https://github.com/SonghaiFan/frankie-dictionary"><picture data-monochrome="frankie-dictionary"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-dictionary-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-dictionary.png" width="32" height="32" alt="Blue Dictionary" title="Blue Dictionary" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-mbti"><picture data-monochrome="frankie-mbti"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-mbti-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-mbti.png" width="32" height="32" alt="Frankie MBTI" title="Frankie MBTI" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-cards"><picture data-monochrome="frankie-cards"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-cards-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-cards.png" width="32" height="32" alt="Frankie Cards" title="Frankie Cards" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-onitama"><picture data-monochrome="frankie-onitama"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-onitama-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-onitama.png" width="32" height="32" alt="Frankie Onitama" title="Frankie Onitama" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-tarot"><picture data-monochrome="frankie-tarot"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-tarot-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-tarot.png" width="32" height="32" alt="Frankie Tarot" title="Frankie Tarot" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-owspace-api"><picture data-monochrome="frankie-owspace-api"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-owspace-api-badge-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-owspace-api-badge.png" width="32" height="32" alt="OWSPACE Archive" title="OWSPACE Archive · API" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-poker"><picture data-monochrome="frankie-poker"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-poker-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-poker.png" width="32" height="32" alt="Frankie Poker" title="Frankie Poker" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-werewolf"><picture data-monochrome="frankie-werewolf"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-werewolf-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-werewolf.png" width="32" height="32" alt="Werewolf Local" title="Werewolf Local" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-guitar"><picture data-monochrome="frankie-guitar"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-guitar-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-guitar.png" width="32" height="32" alt="Frankie Guitar" title="Frankie Guitar" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-generative-art"><picture data-monochrome="frankie-generative-art"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-generative-art-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-generative-art.png" width="32" height="32" alt="Frankie Generative Art Gallery" title="Frankie Generative Art Gallery" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-brain"><picture data-monochrome="frankie-brain"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-brain-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-brain.png" width="32" height="32" alt="Frankie Brain" title="Frankie Brain" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-list"><picture data-monochrome="frankie-list"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-list-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-list.png" width="32" height="32" alt="Frank’s Life List" title="Frank’s Life List" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-stocks"><picture data-monochrome="frankie-stocks"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-stocks-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-stocks.png" width="32" height="32" alt="Frankie Stocks" title="Frankie Stocks" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-tarot-api"><picture data-monochrome="frankie-tarot-api"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-tarot-api-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-tarot-api.png" width="32" height="32" alt="Frankie Tarot API" title="Frankie Tarot · API" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/frankie-goal"><picture data-monochrome="frankie-goal"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-goal-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/frankie-goal.png" width="32" height="32" alt="Frankie Goal" title="Frankie Goal" /></picture></a>
</p>

<p align="center"><sub>Frankie series · Made by <a href="https://github.com/SonghaiFan">Songhai Fan</a></sub></p>

<!-- series-footer:end -->

<p align="right"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/brand/signature-dark.svg"><img src=".github/brand/signature-light.svg" width="90" alt="Frankie"></picture></p>
