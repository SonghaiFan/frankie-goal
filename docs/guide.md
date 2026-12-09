# Frankie Goal / Project guide

[← README](../README.md)

Complete setup, behavior and technical notes. Unless stated otherwise, run commands from the repository root.

一个本地的目标与计划应用：目标 → 章节 → 关卡 → 每天的清单 → 做完。

## Features

- **目标**：AI 把目标拆成几章，每章一句通关标准；只展开眼前这一章的关卡，后面的章节等走到了再展开。
- **计划**：排进计划的目标每天自动得到一张清单——今天的一次性事项加上今天轮到的重复事项。做完今天，明天的已经排好。
- **执行**：「今天先做这一件」会从当前任务提取一个 5 分钟的起步动作。专注结束后可以接着做，整项做完再确认。
- **回看**：「做过的」按季 → 月 → 周 → 日只读回看；本地保存，JSON 备份与导入。

## Getting started

需要 Node.js 22.18+（或 Node.js 24+）和 npm。

```sh
npm install
cp .env.example .env.local
npm run dev
```

打开 http://localhost:3000。AI 拆解通过 [OpenRouter](https://openrouter.ai/docs/api/reference/streaming) 调用，使用服务端 `OPENROUTER_API_KEY`，可通过 `OPENROUTER_MODEL` 指定账户可用的模型；默认采用 `google/gemini-3.1-pro-preview`，也可换用 OpenRouter 上支持[结构化输出](https://openrouter.ai/docs/guides/features/structured-outputs)的模型。密钥不会被打包到浏览器。未配置密钥时，手动目标、行动、日程、笔记和备份仍可使用。

## Project notes

### 工作流程

详细设计见 [planning-model.md](planning-model.md)。

1. **目标页（看和定）**：输入目标并回车。AI 先分章（3–6 章，每章有通关标准和大约天数），只给第一章写关卡；生成过程中按同样的章节路径流式显示。可以加关卡、把超过 1 小时的关卡往下拆（拆出来的小关卡就在这个关卡里面，点进去看下一层）、跳过章节。重复练习的关卡由 AI 定次数（如「每周一次，共 5 次」），显示为 ↻ 0/5。
2. **排进计划**：当前章下面的「排进计划」是目标进入计划的唯一入口。
3. **计划页（做）**：每个排进计划的目标当天自动生成清单：按顺序取当前章里 ≤ 1 小时的小关卡凑满当天时间，遇到还太大的关卡先自动拆开。不想今天做的项可以用 × 拿掉。最上面是「今天先做这一件」，点「先做 5 分钟」开始倒计时；清单里对应那一项有红色标记。勾掉 AI 标了「拿下关卡」的事项会自动拿下关卡，其余关卡在「本章关卡」里点一下拿下。
4. **一天结束**：全部划完后盖章、连续天数 +1，明天的清单直接排好。想继续时，点「继续做下一项」可提前做已排好的一次性任务，或从当前章接着排一项。提前完成的任务记在今天，重复事项照原日期做。没划完的第二天自动带过来（标「昨天的」），拖了 3 天以上的折叠起来问一句还要不要。重复事项漏了一次会补在最后，保证做满次数。
5. **通关**：本章关卡全部拿下后出现通关检测，「通关」解锁并展开下一章，「再练几天」补 1–2 个关卡。
6. **做过的**：只显示有记录的日子，按季 → 月 → 周 → 日展开查看每天做了什么。

没有配置 `OPENROUTER_API_KEY` 时，每天的清单直接用本章未拿下的关卡；手动建目标、加关卡、备份照常可用。

### 备份

数据保存在当前浏览器。首页每段对话旁的导出按钮会把该对话、关联目标、计划和任务进度存成一个 JSON 文件。还没定下目标的对话也可以导出，包括草稿。

首页的「导入对话」每次读取一个由当前版本导出的对话文件，包含 `version`、`thread`、`plan`、`tasks`。草稿的 `plan` 为 `null`，`tasks` 为空。导入后，对话会加入列表。遇到同一段对话或同一个目标时保留本地版本。

### 结构

- `src/lib/days.ts`：章节与每一天的纯函数（关卡树、取下一批叶子、带过来、重复事项、组装一天、连续天数），测试在 `tests/days.test.ts`。
- `src/lib/scheduler.ts`：重复规则（频率解析、展开日期、做满次数）和关卡时长判断。
- `src/app/api/goals`、`api/split`、`api/chapter`：分章生成、把一个关卡拆到一小时以内、展开或补充章节。
- `src/components/ChapterPath.tsx`（目标页与计划页的每个目标）、`AutoDay.tsx`、`DayList.tsx`、`NextAction.tsx`、`History.tsx`。
- `src/lib/store.ts`：本地持久化与所有改动；`src/lib/goal-data.ts`：数据类型、备份校验和日期工具。

本项目是本地个人规划应用，没有用户账户与云端同步。公开部署 AI 接口前应添加访问控制及用量限制。

## Development

```sh
npm run typecheck
npm test
npm run build
npm start
```

Banner sources and update instructions: [README artwork](readme/README.md).
