"""Frankie Goal story page, based on an explicitly researched source revision."""
import hashlib
import html
import json
import re
import shutil
import subprocess

H = html.escape
RESEARCH_REVISION = '739a2311f08a5dc647d747aea3b9f73fff7bdf9b'
RESEARCH_BRANCH = 'feat/day-by-day-chapters'

# Small primary-source extracts, served as inert text. No runtime configuration is read.
EXCERPTS = {
    'model': [('src/features/goals/types.ts', 16, 36), ('src/features/goals/types.ts', 60, 97), ('src/lib/goal-data.ts', 4, 30)],
    'planning': [('src/lib/days.ts', 199, 231), ('src/lib/days.ts', 251, 271)],
    'state': [('src/lib/store.ts', 168, 197), ('src/components/DataControls.tsx', 14, 24), ('src/components/DataControls.tsx', 43, 54)],
    'ai': [('src/components/AutoDay.tsx', 28, 47), ('src/features/goals/day-client.ts', 59, 84), ('src/features/goals/server/ai.ts', 11, 27)],
}

COPY = {
    'en': {
        'title': 'Keep the goal.\nPlan the day.',
        'intro': "A chapter-based workspace that keeps today’s work connected to the goal it came from.",
        'open': 'Open Frankie Goal',
        'nav': ['The model', 'A day’s work', 'Underneath'],
        'caption': 'A real manual example, captured on 2 December 2026.',
        'alt': 'Frankie Goal chapter interface with a manually created portfolio goal and a thirty-minute checkpoint.',
        'opening': 'There are two different questions inside a goal: what needs to happen, and what belongs in today. Frankie Goal gives them different structures, then keeps the connection between them.',
        'model_title': 'A path, with room to unfold.',
        'model_body': [
            'A goal contains chapters. A chapter contains checkpoints, and a checkpoint can contain smaller, ordered pieces. The first chapter opens while later chapters remain locked. Detail belongs to the part of the path currently being worked on.',
            'The day’s list draws from that same tree. Each item keeps the identifiers of its goal, chapter and checkpoint. Checking off a selected leaf can clear the checkpoint it belongs to; clearing its children can clear their parent. The overview and the day are two views of related work.'
        ],
        'figure': [('Goal', 'The overall direction', 'PlanResponse'), ('Chapter', 'The current part of the path', 'PlanPhase'), ('Checkpoint', 'An ordered tree of work', 'PlanStep'), ('Day item', 'A reference back to that work', 'ScheduledTask')],
        'figure_note': 'The underlying data relationships, drawn as a conceptual figure. This is not an app screen.',
        'model_link': 'Read the model types',
        'day_title': 'A day is selected from the plan.',
        'day_body': [
            'The planning code walks the current chapter’s unfinished leaves in order. It skips work already on a pending list and uses a daily effort budget to decide how much new work to take. That budget guides selection; it is not a promise that every day fits a hard time limit.',
            'One-off work and repeated practice also behave differently. Unfinished one-off items carry forward. A missed recurring occurrence is marked skipped, while recurrence rules determine later runs. Older carryovers move behind fresh work instead of silently filling the front of every list.'
        ],
        'day_note': 'Order comes from the checkpoint tree and chapter state. The current model does not implement a general dependency graph or a clock-time calendar scheduler.',
        'day_link': 'Read daily selection and assembly',
        'state_title': 'Local state. A\u00a0defined AI boundary.',
        'state_body': [
            'Plans and task records persist in this browser through Zustand and localStorage. Work history is derived from those records, grouped into days, weeks, months and quarters. It is a view of stored state, rather than an immutable event log.',
            'JSON export makes a portable backup. Import validates the data and replaces the workspace after confirmation. Moving to another device therefore calls for an exported copy; browser-local storage is not cross-device sync.'
        ],
        'ai_body': [
            'Manual goal entry updates local state. AI-assisted generation sends the relevant goal context to the app’s server and its configured OpenRouter provider. The model proposes content; code applies date, order and recurrence rules and manages state transitions.',
            'Some requests are part of the workflow: planning may automatically ask for a split when it meets work with an unknown estimate or more than one hour of effort. Opening or extending chapters can send path and recent-history context. Starting a focus action also requests a suggestion. Failed splitting can fall back to the unsplit work.'
        ],
        'state_link': 'Read persistence and backup handling',
        'ai_link': 'Read the AI request boundary',
        'source_title': 'About these implementation notes',
        'source_body': 'This article follows the researched chapter implementation on feat/day-by-day-chapters. The linked excerpts are snapshots of that source; the opening is an authentic earlier capture. They are not a verification of the deployed app’s current revision.',
        'stack': 'The app uses Next.js, React, TypeScript and Zustand. This separate page is a static Python build with native CSS.',
        'repository': 'Repository',
        'skip': 'Skip to content',
    },
    'zh': {
        'title': '保留大方向。\n只安排眼前这一天。',
        'intro': '用章节组织目标，让今天做的事，始终连着它原本要通向的地方。',
        'open': '打开 Frankie Goal',
        'nav': ['设计模型', '一天的工作', '技术与边界'],
        'caption': '真实手动示例，采集于 2026 年 12 月 2 日。',
        'alt': 'Frankie Goal 的章节界面，展示手动创建的作品集目标与一个三十分钟关卡。',
        'opening': '一个目标里，其实有两个问题：要发生哪些事，以及今天应该做什么。Frankie Goal 用不同的结构回答它们，再把两者连在一起。',
        'model_title': '一条逐渐展开的路径。',
        'model_body': [
            '目标包含章节，章节包含关卡，关卡还可以包含有顺序的小关卡。第一章先打开，后面的章节暂时锁定。细节集中在正在推进的这一段路径上。',
            '当天清单也来自这棵树。每一项都保留目标、章节与关卡的标识。勾掉一片选中的叶子，可以完成对应的关卡；子项全部完成，也能让父项完成。总览与今天，展示的是彼此关联的工作。'
        ],
        'figure': [('目标', '整体要去的方向', 'PlanResponse'), ('章节', '眼前这一段路径', 'PlanPhase'), ('关卡', '有顺序的工作树', 'PlanStep'), ('当天事项', '指向原有工作的记录', 'ScheduledTask')],
        'figure_note': '底层数据关系的概念示意，并非应用界面。',
        'model_link': '阅读模型类型',
        'day_title': '一天，从原有计划中选出来。',
        'day_body': [
            '排期代码按顺序遍历当前章节中尚未完成的叶子，跳过已经进入待办清单的工作，再依据每日精力额度选取新内容。这个额度引导选择，并不保证一天的工作严格落在某个时间上限内。',
            '一次性工作与重复练习，也有不同的处理方式。没做完的一次性事项带到后一天；错过的一次重复记录为跳过，后续次数由重复规则计算。带过来太久的事项会排到新工作之后，不会一直悄悄占据清单最前面。'
        ],
        'day_note': '顺序来自关卡树与章节状态。当前模型没有实现任意依赖图，也不是按钟点排布的日历调度器。',
        'day_link': '阅读当天事项的选择与组装',
        'state_title': '本地状态，清楚的 AI 边界。',
        'state_body': [
            '目标与任务记录通过 Zustand 和 localStorage 保存在这个浏览器中。工作历史从这些记录派生出来，按日、周、月、季度组织。它是存储状态的一个视图，并非不可修改的事件日志。',
            'JSON 导出提供可携带的备份。导入会先校验数据，再经确认替换当前工作区。因此，更换设备需要先导出一份副本；浏览器本地存储本身不等于跨设备同步。'
        ],
        'ai_body': [
            '手动创建目标只更新本地状态。AI 辅助生成会把相关目标背景发往应用服务端，以及服务端配置的 OpenRouter 服务。模型提供内容建议，代码执行日期、顺序与重复规则，并管理状态变化。',
            '部分请求会随流程发生：排期遇到未估时或超过一小时的工作时，可能自动请求拆分；打开或补充章节时，可能发送路径与近期工作记录；开始专注动作也会请求建议。拆分失败时，流程可以退回原样的一整块工作。'
        ],
        'state_link': '阅读持久化与备份处理',
        'ai_link': '阅读 AI 请求边界',
        'source_title': '关于这份实现笔记',
        'source_body': '本文依据 feat/day-by-day-chapters 分支中已研究的章节实现撰写。链接中的代码节选是该源码的快照，开场则使用此前真实采集的画面；它们不代表已核验线上应用当前部署的版本。',
        'stack': '应用使用 Next.js、React、TypeScript 与 Zustand。这个独立介绍页由 Python 静态构建，采用原生 CSS。',
        'repository': '代码仓库',
        'skip': '跳至正文',
    },
}


def emit_sources(repo, out):
    dest = out / 'sources'
    dest.mkdir(exist_ok=True)
    for name, parts in EXCERPTS.items():
        chunks = [f'Frankie Goal: selected implementation source\nBranch: {RESEARCH_BRANCH}\nRevision: {RESEARCH_REVISION}\n\nThese are source excerpts, not runtime data or deployed-service verification.\n']
        for path, start, end in parts:
            try:
                source = subprocess.check_output(['git', 'show', f'{RESEARCH_REVISION}:{path}'], cwd=repo, text=True).splitlines()
            except subprocess.CalledProcessError:
                source = (repo / path).read_text().splitlines()
            chunks.append(f'\n{path}, lines {start}-{min(end, len(source))}\n' + '\n'.join(f'{i+1:4}  {line}' for i,line in enumerate(source) if start <= i+1 <= end) + '\n')
        (dest / f'{name}.txt').write_text(''.join(chunks))


def apply(repo, out):
    media = out / 'media'
    media.mkdir(exist_ok=True)
    shutil.copy(repo/'site/landing.css', out/'landing.css')
    for name in ['chapters-current.png', 'chapters-mobile.png']:
        shutil.copy(repo/'site/assets'/name, media/name)
    shutil.copy(repo/'public/frankie-goal-symbol.svg', media/'paddle.svg')
    shutil.copy(repo/'public/frankie-goal-symbol-dark.svg', media/'paddle-dark.svg')
    shutil.copy(repo/'public/frankie-goal-symbol-white.svg', media/'paddle-white.svg')
    emit_sources(repo, out)
    cfg = json.loads((repo/'site/project.json').read_text())
    digest = hashlib.sha256((out/'landing.css').read_bytes()).hexdigest()[:12]
    for lang,c in COPY.items():
        zh = lang == 'zh'
        pre = '../' if zh else './'
        page = out/('zh/index.html' if zh else 'index.html')
        text = page.read_text()
        title = ' '.join(f'<span>{H(line)}</span>' for line in c['title'].splitlines())
        paras = lambda key: ''.join(f'<p>{H(p)}</p>' for p in c[key])
        source = lambda key,label: f'<a class="source-link" href="{pre}sources/{key}.txt">{H(label)} <span aria-hidden="true">↗</span></a>'
        header = f'''
        <header class="goal-header shell">
          <a class="goal-brand" href="{pre}"><picture><source media="(prefers-color-scheme: dark)" srcset="{pre}media/paddle-dark.svg"><img src="{pre}media/paddle.svg" width="36" height="36" alt=""></picture>Frankie Goal</a>
          <nav class="section-nav" aria-label="{'页面导航' if zh else 'Page navigation'}">
            <a href="#workflow">{H(c['nav'][0])}</a>
            <a href="#planning">{H(c['nav'][1])}</a>
            <a href="#screens">{H(c['nav'][2])}</a>
          </nav>
          <nav class="language" aria-label="{'语言' if zh else 'Language'}">
            <a href="{pre}" lang="en" hreflang="en" {'aria-current="page"' if not zh else ''}>EN</a>
            <a href="{pre}zh/" lang="zh-CN" hreflang="zh-CN" {'aria-current="page"' if zh else ''}>中文</a>
          </nav>
        </header>'''
        hero = f'''
        <section class="story-hero shell" aria-labelledby="hero-title">
          <div class="hero-copy">
            <h1 id="hero-title">{title}</h1>
            <div class="hero-action">
              <p>{H(c['intro'])}</p>
              <a class="goal-primary" href="{cfg['app_url']}">{H(c['open'])}<span aria-hidden="true">↗</span></a>
            </div>
          </div>
          <figure class="hero-product">
            <div class="hero-stage">
              <div class="hero-window">
                <picture>
                  <source media="(max-width: 599px)" srcset="{pre}media/chapters-mobile.png" width="390" height="844">
                  <img src="{pre}media/chapters-current.png" alt="{H(c['alt'], quote=True)}" width="1720" height="1224" fetchpriority="high">
                </picture>
              </div>
            </div>
            <figcaption>{H(c['caption'])}</figcaption>
          </figure>
        </section>'''
        model = ''.join(
            f'<li><strong>{H(label)}</strong><span>{H(desc)}</span><code>{H(kind)}</code></li>'
            for label, desc, kind in c['figure']
        )
        article = f'''
        <article class="story">
          <div class="story-opening shell"><p>{H(c['opening'])}</p></div>
          <section class="story-section model-story shell" id="workflow">
            <h2 id="use">{H(c['model_title'])}</h2>
            <div class="story-copy">{paras('model_body')}</div>
            <figure class="model-figure">
              <ol role="list">{model}</ol>
              <figcaption>{H(c['figure_note'])}</figcaption>
            </figure>
            {source('model', c['model_link'])}
          </section>
          <section class="story-section day-story" id="planning">
            <div class="shell">
              <h2>{H(c['day_title'])}</h2>
              <div class="story-copy">{paras('day_body')}</div>
              <p class="boundary-note">{H(c['day_note'])}</p>
              {source('planning', c['day_link'])}
            </div>
          </section>
          <section class="story-section state-story shell" id="screens">
            <h2>{H(c['state_title'])}</h2>
            <div class="story-copy">
              <div>{paras('state_body')}{source('state', c['state_link'])}</div>
              <div>{paras('ai_body')}{source('ai', c['ai_link'])}</div>
            </div>
          </section>
          <aside class="source-notes shell" id="start">
            <h2>{H(c['source_title'])}</h2>
            <div><p>{H(c['source_body'])}</p><p>{H(c['stack'])}</p></div>
          </aside>
        </article>'''
        body = f'<main id="main">{hero}{article}</main>'
        footer = f'<footer class="goal-footer shell"><a href="https://github.com/{cfg["repository"]}">{H(c["repository"])} ↗</a><span>Frankie Goal</span><img src="{pre}media/signature.svg" width="88" height="34" alt="Frankie"></footer>'
        text = re.sub(r'<header\b[^>]*>.*?</header>', lambda m:header, text, count=1, flags=re.S)
        text = re.sub(r'<main\b[^>]*>.*?</main>', lambda m:body, text, count=1, flags=re.S)
        text = re.sub(r'<footer\b[^>]*>.*?</footer>', lambda m:footer, text, count=1, flags=re.S)
        text = re.sub(r'<link[^>]+href="[^\"]*(?:style|landing)\.css[^\"]*"[^>]*>', '', text)
        text = re.sub(r'<script[^>]+src="[^\"]*(?:landing|demo)\.js[^\"]*"[^>]*></script>', '', text)
        text = text.replace('franklin-goal', 'Frankie Goal').replace('Franklin Goal', 'Frankie Goal')
        text = re.sub(r'<title>.*?</title>', f'<title>Frankie Goal | {H(c["title"].replace(chr(10), " "))}</title>', text)
        text = re.sub(r'(<meta (?:name="description"|property="og:description") content=")[^"]*(")', lambda m:m[1]+H(c['intro'],quote=True)+m[2], text)
        text = re.sub(r'<meta name="theme-color" content="[^"]*">', '<meta name="theme-color" content="#f4f2ee">', text)
        text = text.replace('</head>', f'<link rel="stylesheet" href="{pre}landing.css?v={digest}"></head>')
        page.write_text(text)
