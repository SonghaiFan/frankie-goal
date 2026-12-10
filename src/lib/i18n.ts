import type { Language } from "@/features/goals/types";

export interface Copy {
  common: {
    brand: string;
    back: string;
    cancel: string;
    confirm: string;
    retry: string;
    undo: string;
    delete: string;
    skip: string;
    close: string;
    fold: string;
    unnamed: string;
    unnamedTask: string;
    loading: string;
    today: string;
    tomorrow: string;
    chapterDefault: string;
    estimatePending: string;
    coachPrefix: string;
    userPrefix: string;
    noThanks: string;
  };
  nav: {
    mainAria: string;
    homeAria: string;
    streakTitle: string;
    streak: (days: number) => string;
  };
  ai: {
    title: string;
    triggerTitle: string;
    triggerAria: (engine: string, model: string | null) => string;
    dialogAria: string;
    engine: string;
    model: string;
    reasoning: string;
    reasoningAria: string;
    language: string;
    languageAria: string;
    defaultModel: string;
    cliDefault: string;
    customModel: string;
    customModelAria: string;
    customModelPlaceholder: string;
    decidedByCli: string;
    statusCloud: string;
    statusLocal: string;
    statusMissing: string;
    statusNeedKey: string;
    apiKeyLabel: string;
    apiKeyPlaceholder: string;
    apiKeyServerPlaceholder: string;
    apiKeyHint: string;
    apiKeyGetLink: string;
    apiKeyShow: string;
    apiKeyHide: string;
    apiKeyClear: string;
    openKeyCta: string;
    mcpConfig: string;
    copied: string;
    setupGuide: string;
    setupBtn: string;
    guideTitle: (engine: string) => string;
    guideSubtitle: string;
    guideStepInstall: string;
    guideStepLogin: string;
    guideStepLoginHint: string;
    guideStepVerify: string;
    guideStepVerifyHint: string;
    guideRecheck: string;
    guideChecking: string;
    guideTestBtn: string;
    guideTesting: string;
    guideInstalled: (version?: string) => string;
    guideNotFound: string;
    guideTestOk: (ms: number) => string;
    guideTestFailed: string;
    guideDocsLink: string;
    guideCopyCmd: string;
    guideReadySwitch: (engine: string) => string;
    openSetupCta: string;
    effort: Record<"low" | "medium" | "high", { label: string; hint: string }>;
    backends: Record<
      "claude" | "codex" | "gemini" | "openrouter",
      { label: string; shortLabel: string; description: string; defaultModelLabel: string }
    >;
  };
  coach: {
    panelHeading: string;
    switcherAria: string;
    existingGoals: string;
    halfTalked: string;
    newGoalOption: string;
    newGoalBtn: string;
    newGoalTitle: string;
    newGoalSubject: string;
    collapseAria: string;
    returnToGoal: string;
    collapseBtn: string;
    contextKindGoal: string;
    contextKindDraft: string;
    contextKindNew: string;
    contextTitleNew: string;
    chatPillGoal: (title: string) => string;
    chatPillDraft: (title: string) => string;
    chatPillNew: string;
    pillsNavAria: string;
    pillToday: string;
    pillGoals: string;
    pillChat: string;
    welcomeSloganBefore: string;
    welcomeSloganAccent: string;
    welcomeSloganAfter: string;
    newGoalSloganBefore: string;
    newGoalSloganAccent: string;
    newGoalSloganAfter: string;
    landingSub: string;
    openingWelcome: string;
    openingStuck: string;
    openingGoal: string;
    openingDefault: string;
    planReadyMessage: string;
    planReadyToast: string;
    viewGoal: string;
    planGenFailed: string;
    manualCreated: string;
    launcherToFloat: string;
    launcherToStage: string;
    launcherToOpen: string;
    whyPrefix: string;
  };
  intake: {
    examples: readonly [string, string, string];
    logAria: string;
    generating: string;
    replying: string;
    streamingAria: string;
    streamingLabel: string;
    expandTitle: string;
    noReplyYet: string;
    retryReply: string;
    fallbackReplyError: string;
    proposalAria: string;
    proposalFallbackTitle: string;
    proposalMove: (from: string, to: string) => string;
    proposalConfirm: string;
    proposalDismiss: string;
    proposalStale: string;
    proposalMoved: (date: string) => string;
    proposalRestored: (date: string) => string;
    proposalUndoFailed: string;
    resetAria: string;
    resetQuestion: (goal: string) => string;
    resetNote: string;
    resetConfirm: string;
    resetDone: string;
    briefGoalLabel: string;
    briefContextLabel: string;
    briefSave: string;
    briefGenerate: string;
    briefEdit: string;
    briefLockedMsg: string;
    startPlanBtn: string;
    inputAriaReply: string;
    inputAriaGoal: string;
    placeholderGoal: string;
    placeholderReply: string;
    sendAria: string;
    manualCreate: string;
    scrollLatestLabel: string;
    scrollLatestAria: string;
  };
  paddle: {
    stampQuips: readonly string[];
  };
  today: {
    title: string;
    emptyTitle: string;
    emptySub: string;
    pickGoalBtn: string;
    newGoalBtn: string;
    doneCount: (done: number, total: number) => string;
    progressAria: string;
    weekdays: readonly [string, string, string, string, string, string, string];
    formatDate: (date: Date) => string;
    allDoneHeadline: string;
    streakDays: (days: number) => string;
    moreBtn: string;
    moreBtnInline: string;
    schedulingNext: string;
    scheduleNextFailed: string;
    nothingToday: string;
    tomorrowHeading: string;
    tomorrowCount: (count: number) => string;
    kickoffKicker: string;
    kickoffDefaultTitle: string;
    kickoffTimerAria: string;
    kickoffTimeUp: string;
    kickoffLeave: string;
    kickoffCancel: string;
    kickoffFinish: string;
    kickoffFinishedRemark: (title: string) => string;
    kickoffCanceledRemark: (title: string) => string;
    kickoffFallbackAction: string;
    passKicker: string;
    passQuestionOutcome: (outcome: string) => string;
    passQuestionTitle: (title: string) => string;
    passConfirm: string;
    passNotYet: string;
    passStamp: string;
  };
  dayList: {
    listAria: (date: string) => string;
    activeFocusAria: string;
    completeAria: (title: string) => string;
    habitRatioTitle: string;
    startedBadge: string;
    carriedBadge: string;
    skippedBadge: string;
    kickoffBtnTitle: string;
    kickoffResume: string;
    kickoffPreparing: string;
    kickoffStart: string;
    skipRestoreTitle: string;
    skipTitle: string;
    skipUndo: string;
    skipRestoredRemark: (title: string) => string;
    skippedRemark: (title: string) => string;
    unscheduleAria: (title: string) => string;
    unscheduleTitle: string;
    unscheduledRemark: (title: string) => string;
    restoredRemark: (title: string) => string;
    restoreFailedRemark: (title: string) => string;
    uncheckedRemark: (title: string) => string;
    finishingStreak: (days: number) => string;
    finishingDay: string;
    stalePrompt: (count: number) => string;
    staleKeep: string;
    staleDiscard: string;
  };
  autoDay: {
    restDay: (isToday: boolean) => string;
    planAnyway: string;
    planningFallback: (label?: string) => string;
  };
  goals: {
    title: string;
    subtitle: string;
    newGoalBtn: string;
    states: {
      chat: string;
      ready: string;
      active: string;
      done: string;
      skipped: string;
    };
    todayLeft: (count: number) => string;
    todayDone: string;
    todayScheduled: string;
    clickToStart: string;
    clickToContinue: string;
    exportAria: (title: string) => string;
    exportTitle: string;
    deleteAria: (title: string) => string;
    deletedGoalToast: (title: string) => string;
    restoredGoalToast: (title: string) => string;
    deletedDraftToast: string;
    emptyTitle: string;
    emptySub: string;
    createFirstBtn: string;
    historyLabel: string;
  };
  plan: {
    chapterTag: (current: number, total: number, title: string) => string;
    ctaTitle: string;
    ctaSub: string;
    startBtn: string;
    adjustBtn: string;
    restartBtn: string;
    goTodayPass: string;
    goTodayWork: string;
    chatWithCoach: string;
    whyThisPath: string;
    splittingStatus: string;
    addStepAria: string;
    addStepMorePlaceholder: string;
    addStepFirstPlaceholder: string;
    plannedDoneTitle: string;
    plannedTitle: string;
    whyStepPrefix: string;
    kickoffPrefix: string;
    stepDecompose: string;
    stepOpen: string;
    stepClose: string;
    stepDig: string;
    stepsUnit: string;
    exportSummary: string;
    exportRecurring: string;
    exportPhase: string;
    exportCopy: string;
    exportCopied: string;
    exportDownload: string;
    exportKickoff: string;
    exportCopiedToast: string;
    exportCopyFailed: string;
    exportDownloadedToast: string;
    stats: {
      sheetAria: string;
      checkpoints: string;
      effortLeft: string;
      ofBrokenDown: (value: number, unit: string) => string;
      timeline: string;
      daysUnit: string;
      activeDays: (days: number) => string;
      repeats: string;
      repeatsUnit: string;
      taskMixAria: string;
      hoursUnit: string;
      minutesUnit: string;
    };
  };
  chapters: {
    listAria: string;
    subStepsAria: (title: string) => string;
    oneSittingNote: (minutes: number) => string;
    clearedAria: string;
    skippedBadge: string;
    daysPassed: (days: number) => string;
    passedBadge: string;
    checkpointsAria: string;
    skipChapter: string;
    skipChapterConfirm: (title: string) => string;
    reopenChapter: string;
    allDone: string;
    allSkippedTitle: string;
    allSkippedSub: string;
    progressDays: (days: number) => string;
    progressJustStarted: string;
    progressEstimated: (days: number) => string;
    progressCheckpoints: (cleared: number, total: number) => string;
  };
  history: {
    defaultLabel: string;
    empty: string;
    deletedGoal: string;
    ratioTitle: string;
    monthLabel: (monthIndex: number) => string;
    weekLabel: (weekNum: number) => string;
    daySub: (weekday: number) => string;
    dayLabel: (date: Date, isToday: boolean) => string;
  };
  data: {
    importBtn: string;
    importFileAria: string;
    exportedToast: string;
    exportFailed: string;
    fileTooLarge: string;
    importedToast: string;
    alreadyExistsToast: string;
    importFailed: string;
  };
  researchPrompt: {
    btnLabel: string;
    btnAria: (title: string) => string;
    copiedToast: string;
    copyFailedToast: string;
    build: (args: {
      goal?: string;
      context?: string;
      title: string;
      instructions?: string;
      rationale?: string;
      acceptance?: string;
    }) => string;
  };
  jobs: {
    splitFailed: string;
    planningDay: (isToday: boolean) => string;
    splittingStep: (title: string) => string;
    noAiFallback: string;
    splitFallback: string;
    openingChapter: (title: string) => string;
    extendingChapter: string;
    chapterFailed: (reason: string) => string;
    nextStepFallback: string;
  };
  apiErrors: {
    generateFailed: string;
    unreadableStream: string;
    interrupted: string;
    noKickoff: string;
    coachNoReply: string;
    localAgentNoReply: string;
  };
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAYS_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

export const COPY: Record<Language, Copy> = {
  zh: {
    common: {
      brand: "Frankie Goal",
      back: "返回",
      cancel: "取消",
      confirm: "确认",
      retry: "重试",
      undo: "撤销",
      delete: "删除",
      skip: "跳过",
      close: "关闭",
      fold: "收起",
      unnamed: "未命名",
      unnamedTask: "未命名任务",
      loading: "稍等，正在准备…",
      today: "今天",
      tomorrow: "明天",
      chapterDefault: "第一章",
      estimatePending: "待估算",
      coachPrefix: "教练：",
      userPrefix: "你：",
      noThanks: "算了",
    },
    nav: {
      mainAria: "主导航",
      homeAria: "Frankie Goal，回到首页",
      streakTitle: "连续交差的天数",
      streak: (days) => `连续 ${days} 天`,
    },
    ai: {
      title: "设置",
      triggerTitle: "AI 引擎、模型与语言设置",
      triggerAria: (engine, model) => `设置：${engine}${model ? ` · ${model}` : ""}，中文`,
      dialogAria: "AI 教练设置",
      engine: "引擎",
      model: "模型",
      reasoning: "推理",
      reasoningAria: "推理强度",
      language: "语言",
      languageAria: "界面与教练语言",
      defaultModel: "默认",
      cliDefault: "CLI 默认",
      customModel: "自定义",
      customModelAria: "自定义模型 ID",
      customModelPlaceholder: "模型 ID，留空用默认",
      decidedByCli: "由 CLI 决定",
      statusCloud: "云端",
      statusLocal: "本地",
      statusMissing: "未安装",
      statusNeedKey: "需填 Key",
      apiKeyLabel: "OpenRouter API Key",
      apiKeyPlaceholder: "粘贴你的 sk-or-v1-... Key",
      apiKeyServerPlaceholder: "留空使用服务端默认 Key",
      apiKeyHint: "仅保存在当前浏览器本地，网页版可直接在线使用。",
      apiKeyGetLink: "获取 Key ↗",
      apiKeyShow: "显示 Key",
      apiKeyHide: "隐藏 Key",
      apiKeyClear: "清空 Key",
      openKeyCta: "填入 API Key →",
      mcpConfig: "MCP 配置",
      copied: "已复制",
      setupGuide: "连接向导",
      setupBtn: "去配置",
      guideTitle: (engine) => `连接 ${engine}`,
      guideSubtitle: "复用你本机已有的 AI 订阅，免填 API Key，教练直接通过 MCP 读写目标。",
      guideStepInstall: "1. 安装 CLI（若已安装可跳过）",
      guideStepLogin: "2. 打开「终端」登录一次",
      guideStepLoginHint: "粘贴后按回车，按浏览器提示完成登录即可。",
      guideStepVerify: "3. 回来检测并连通",
      guideStepVerifyHint: "装好后点下方检测，检测到会自动为你切过去。",
      guideRecheck: "重新检测",
      guideChecking: "检测中…",
      guideTestBtn: "测试连接",
      guideTesting: "正在连通测试…",
      guideInstalled: (ver) => (ver ? `已安装 · ${ver}` : "已安装"),
      guideNotFound: "还没检测到本机安装",
      guideTestOk: (ms) => `已连通（${(ms / 1000).toFixed(1)}s），现在就能直接开聊！`,
      guideTestFailed: "连接没通，请先确认已在终端完成登录。",
      guideDocsLink: "官方文档 ↗",
      guideCopyCmd: "复制命令",
      guideReadySwitch: (engine) => `检测到 ${engine} 已就绪，已自动为你切换！`,
      openSetupCta: "配置本地 AI →",
      effort: {
        low: { label: "低", hint: "响应最快" },
        medium: { label: "中", hint: "速度与质量平衡" },
        high: { label: "高", hint: "深度思考" },
      },
      backends: {
        claude: {
          label: "Claude Code（本地订阅 + MCP）",
          shortLabel: "Claude",
          description: "复用本机 claude 订阅，通过 MCP 直接读写目标，支持续聊",
          defaultModelLabel: "CLI 默认",
        },
        codex: {
          label: "OpenAI Codex（本地订阅 + MCP）",
          shortLabel: "Codex",
          description: "复用本机 codex 订阅，通过 MCP 直接读写目标",
          defaultModelLabel: "CLI 默认",
        },
        gemini: {
          label: "Gemini（Antigravity + MCP）",
          shortLabel: "Gemini",
          description: "通过本机 Antigravity（agy）登录态调用 Gemini 与 MCP",
          defaultModelLabel: "CLI 默认",
        },
        openrouter: {
          label: "内置 API（OpenRouter）",
          shortLabel: "内置 API",
          description: "使用服务端配置的 OPENROUTER_API_KEY",
          defaultModelLabel: "默认（Flash Lite）",
        },
      },
    },
    coach: {
      panelHeading: "目标教练",
      switcherAria: "切换对话对象",
      existingGoals: "已有目标",
      halfTalked: "聊到一半",
      newGoalOption: "+ 新建目标",
      newGoalBtn: "新目标",
      newGoalTitle: "立个新目标让我盯",
      newGoalSubject: "新建目标",
      collapseAria: "收起对话",
      returnToGoal: "回到目标",
      collapseBtn: "收起",
      contextKindGoal: "目标",
      contextKindDraft: "继续",
      contextKindNew: "新目标",
      contextTitleNew: "立个新目标",
      chatPillGoal: (title) => `汇报：${title}`,
      chatPillDraft: (title) => `继续：${title}`,
      chatPillNew: "立个新目标",
      pillsNavAria: "状态切换",
      pillToday: "今天",
      pillGoals: "目标",
      pillChat: "聊聊",
      welcomeSloganBefore: "别光嘴硬了，把目标",
      welcomeSloganAccent: "拍板",
      welcomeSloganAfter: "下来。",
      newGoalSloganBefore: "又想立 flag？",
      newGoalSloganAccent: "交给我",
      newGoalSloganAfter: "来收拾。",
      landingSub: "你报目标，我立规矩、盯进度。今天这板子落不落，看你够不够听话。",
      openingWelcome: "坐好，说吧——这次想拿下什么目标？步子我来拆，你只管乖乖照做，别让我动板子。",
      openingStuck: "卡在这项了？少找借口，老实说卡在哪，我亲自盯着你过。",
      openingGoal: "来交差了？还是想求我把节奏调轻一点？",
      openingDefault: "坐好，说吧——这次想拿下什么目标？",
      planReadyMessage: "路线拆好了，上去过目。没意见就点「听话，开始执行」，想求情微调直接开口。",
      planReadyToast: "目标拆好了，过来签收。",
      viewGoal: "去签收",
      planGenFailed: "这次没拆出来，别偷笑，再点一次重试。",
      manualCreated: "目标建好了。少藏着掖着，把背景补全，我才好盯着你。",
      launcherToFloat: "退回半身盯着你",
      launcherToStage: "切到全屏好好谈",
      launcherToOpen: "叫教练出来",
      whyPrefix: "听好了，为什么这样拆：",
    },
    intake: {
      examples: [
        "例如：3 个月学会弹一首吉他曲",
        "例如：每天阅读 30 分钟，读完 5 本书",
        "例如：两周做出个人作品集网站",
      ],
      logAria: "和教练的对话",
      generating: "正在给你立规矩、拆路线…",
      replying: "教练正在回你…",
      streamingAria: "实时拆解预览",
      streamingLabel: "路线正在落纸，别乱动…",
      expandTitle: "点开看完整对话",
      noReplyYet: "刚才没接上，别趁机开溜。",
      retryReply: "再问一次",
      fallbackReplyError: "刚才断了一下，别得意。消息给你留着，点重试。",
      proposalAria: "计划调整提案",
      proposalFallbackTitle: "任务改期",
      proposalMove: (from, to) => `从 ${from} 挪到 ${to}`,
      proposalConfirm: "准了，改期",
      proposalDismiss: "算了不改",
      proposalStale: "这条改期过期了，真想挪就重新跟我申请。",
      proposalMoved: (date) => `行，准你挪到 ${date}。到期再拖，板子加倍。`,
      proposalRestored: (date) => `改回 ${date} 了。这才像话。`,
      proposalUndoFailed: "任务已经变了，撤不回去了，老实做吧。",
      resetAria: "重置目标提案",
      resetQuestion: (goal) => `确定把「${goal}」全部打回第一章重来？`,
      resetNote: "所有章节进度和任务会清空重排，原拆解和对话留作案底。",
      resetConfirm: "认栽，重来",
      resetDone: "全部打回第一章了。这次给我老实跟紧。",
      briefGoalLabel: "目标",
      briefContextLabel: "底细与约束",
      briefSave: "改好了，收好",
      briefGenerate: "拍板，拆路线",
      briefEdit: "再改两句",
      briefLockedMsg: "目标我替你锁死了。没异议就点下面拍板，别磨蹭。",
      startPlanBtn: "听话，开始执行",
      inputAriaReply: "回复教练",
      inputAriaGoal: "报上你的目标",
      placeholderGoal: "来交差，或者求我改计划…",
      placeholderReply: "老实回答，别敷衍…",
      sendAria: "发给教练",
      manualCreate: "我自己手动建",
      scrollLatestLabel: "最新",
      scrollLatestAria: "回到底部最新对话",
    },
    paddle: {
      stampQuips: [
        "够听话。这一板子，先饶了你。",
        "算你识相，做完了。板子先歇着。",
        "G♥AL：乖孩子才配划掉这一项。",
        "表现不错，赏你喘口气。下一项别让我催。",
      ],
    },
    today: {
      title: "今天",
      emptyTitle: "今天一张单子都没有",
      emptySub: "先去「目标」里点「听话，开始执行」，不然我可没法盯你。",
      pickGoalBtn: "去挑个目标 →",
      newGoalBtn: "立个新目标",
      doneCount: (done, total) => `已交差 ${done}/${total}`,
      progressAria: "今日完成进度",
      weekdays: WEEKDAYS_ZH,
      formatDate: (d) => `${d.getMonth() + 1}月${d.getDate()}日`,
      allDoneHeadline: "今天的都交差了。够听话，今晚板子挂墙上。",
      streakDays: (days) => `连续第 ${days} 天乖乖交差。`,
      moreBtn: "我还受得了，加码",
      moreBtnInline: "我还行，再给我加一项",
      schedulingNext: "正在给你加码…",
      scheduleNextFailed: "下一项没排出来，别窃喜，重试。",
      nothingToday: "今天没给你留活，难得清净。",
      tomorrowHeading: "明天",
      tomorrowCount: (count) => `${count} 项已经排死，跑不掉的`,
      kickoffKicker: "5 分钟 · 先乖乖起个头",
      kickoffDefaultTitle: "最小启动",
      kickoffTimerAria: "启动动作倒计时",
      kickoffTimeUp: "5 分钟到了。热身结束，别磨蹭，现在立刻把整项拿下。",
      kickoffLeave: "先回清单",
      kickoffCancel: "我怂了，取消",
      kickoffFinish: "起好头了，继续干正事",
      kickoffFinishedRemark: (title) => `「${title}」起好头了。不错，趁热把整项干完，做完立刻回来交差。`,
      kickoffCanceledRemark: (title) => `「${title}」这就撤了？借口我记账上了，调整好立刻滚回来。`,
      kickoffFallbackAction: "别发呆，立刻打开这项任务要用的材料，写下第一句能马上动手的话。",
      passKicker: "通关验货",
      passQuestionOutcome: (outcome) => `${outcome}了吗？别糊弄我。`,
      passQuestionTitle: (title) => `「${title}」真拿下了？`,
      passConfirm: "拿下了，验货",
      passNotYet: "还不够，加练",
      passStamp: "验货通过。算你有点本事，这一板子免了。",
    },
    dayList: {
      listAria: (date) => `${date} 的清单`,
      activeFocusAria: "正在启动这项",
      completeAria: (title) => `完成 ${title}`,
      habitRatioTitle: "已交差 / 必须做满",
      startedBadge: "已动手",
      carriedBadge: "昨天欠的",
      skippedBadge: "这次放过，后面补",
      kickoffBtnTitle: "别拖了，先做 5 分钟最小启动",
      kickoffResume: "回去接着做",
      kickoffPreparing: "准备中…",
      kickoffStart: "5 分钟启动",
      skipRestoreTitle: "恢复这次练习",
      skipTitle: "这次跳过，欠的补在最后",
      skipUndo: "撤回跳过",
      skipRestoredRemark: (title) => `「${title}」恢复了。这才听话。`,
      skippedRemark: (title) => `「${title}」先放你一次，账记在最后，跑不掉。`,
      unscheduleAria: (title) => `取消安排 ${title}`,
      unscheduleTitle: "从今天撤掉",
      unscheduledRemark: (title) => `把「${title}」从今天撤了。别以为就能逃掉。`,
      restoredRemark: (title) => `「${title}」又给你排回来了，老实做。`,
      restoreFailedRemark: (title) => `清单变了，「${title}」塞不回去了。`,
      uncheckedRemark: (title) => `「${title}」勾又取消了？回去重做，做实了再划。`,
      finishingStreak: (days) => `连续第 ${days} 天乖乖交差。今晚板子失业。`,
      finishingDay: "今天这一张，清空了。没白调教。",
      stalePrompt: (count) => `这 ${count} 项你拖了好几天了，打算装死到什么时候？`,
      staleKeep: "留着还债",
      staleDiscard: "认怂清掉",
    },
    autoDay: {
      restDay: (isToday) => `${isToday ? "今天" : "明天"}是休息日，难得放你一马，板子挂墙上。`,
      planAnyway: "偏要加练",
      planningFallback: (label) => `正在排${label ?? "今天"}要交的差…`,
    },
    goals: {
      title: "我的目标",
      subtitle: "点进去接受检阅，或者再立一个新目标让我盯。",
      newGoalBtn: "新建目标",
      states: {
        chat: "聊到一半",
        ready: "待签收",
        active: "盯紧中",
        done: "已通关",
        skipped: "全跳了",
      },
      todayLeft: (count) => `今日还欠 ${count} 项`,
      todayDone: "今日已交差",
      todayScheduled: "已排进今天",
      clickToStart: "点进去签收，别干看着",
      clickToContinue: "点进去把话说完",
      exportAria: (title) => `导出 ${title}`,
      exportTitle: "导出对话",
      deleteAria: (title) => `删除 ${title}`,
      deletedGoalToast: (title) => `「${title}」连带对话都清了。真不打算做了？`,
      restoredGoalToast: (title) => `「${title}」捞回来了，算你还有点骨气。`,
      deletedDraftToast: "这段没聊完的对话清掉了。",
      emptyTitle: "一个目标都没有，打算一直闲着？",
      emptySub: "把你想拿下的事报上来，一分钟给你拆出今天必须动手的第一步。",
      createFirstBtn: "立下第一个目标",
      historyLabel: "交差记录",
    },
    plan: {
      chapterTag: (current, total, title) => `第 ${current}${total > 1 ? `/${total}` : ""} 章 · ${title}`,
      ctaTitle: "规矩我都给你拆好了，签字画押就排进「今天」",
      ctaSub: "先把下面关卡看清楚，想求情改轻一点随时找我聊。",
      startBtn: "听话，开始执行",
      adjustBtn: "找我讨价还价",
      restartBtn: "认栽，重来",
      goTodayPass: "去「今天」验货通关",
      goTodayWork: "去「今天」交差",
      chatWithCoach: "找教练聊聊",
      whyThisPath: "为什么这么拆？",
      splittingStatus: "正在拆成一小时以内的小关卡，别急…",
      addStepAria: "添加关卡",
      addStepMorePlaceholder: "再给自己加一个关卡",
      addStepFirstPlaceholder: "第一个关卡，如「列出作品清单」",
      plannedDoneTitle: "今天这部分交差了",
      plannedTitle: "已经排进日程，别想赖",
      whyStepPrefix: "为什么必须做这一步：",
      kickoffPrefix: "5 分钟起步：",
      stepDecompose: "拆解",
      stepOpen: "展开拆解",
      stepClose: "收起",
      stepDig: "往下拆",
      stepsUnit: "步",
      exportSummary: "摘要",
      exportRecurring: "循环",
      exportPhase: "阶段",
      exportCopy: "复制为 Markdown",
      exportCopied: "已复制",
      exportDownload: "保存 JSON",
      exportKickoff: "5 分钟起步",
      exportCopiedToast: "计划复制好了，别只存着不动手。",
      exportCopyFailed: "复制失败，先给浏览器剪贴板权限再试。",
      exportDownloadedToast: "计划导出来了，记得真做。",
      stats: {
        sheetAria: "目标账本",
        checkpoints: "关卡",
        effortLeft: "还欠投入",
        ofBrokenDown: (value, unit) => `已拆出 ${value} ${unit}`,
        timeline: "周期",
        daysUnit: "天",
        activeDays: (days) => `动手了 ${days} 天`,
        repeats: "重复打磨",
        repeatsUnit: "项",
        taskMixAria: "任务分布",
        hoursUnit: "小时",
        minutesUnit: "分钟",
      },
    },
    chapters: {
      listAria: "章节",
      subStepsAria: (title) => `${title}：下一层`,
      oneSittingNote: (minutes) => `一口气就能干完（${minutes} 分钟以内），排进今天直接上单子，别找借口再拆了。`,
      clearedAria: "已拿下",
      skippedBadge: "跳过",
      daysPassed: (days) => `${days} 天通关`,
      passedBadge: "通关",
      checkpointsAria: "关卡",
      skipChapter: "跳过这章",
      skipChapterConfirm: (title) => `确定要跳过「${title}」？偷懒我可都记着。`,
      reopenChapter: "捡回这章",
      allDone: "全部通关。调教毕业，板子退休。",
      allSkippedTitle: "好家伙，章节全给你跳完了",
      allSkippedSub: "点上面任意一章「捡回这章」，或者干脆从第一章老老实实重来。",
      progressDays: (days) => `已走 ${days} 天`,
      progressJustStarted: "刚起步",
      progressEstimated: (days) => ` · 约 ${days} 天`,
      progressCheckpoints: (cleared, total) => `关卡 ${cleared}/${total}`,
    },
    history: {
      defaultLabel: "交差记录",
      empty: "清白得很，一件都没交过差。划掉第一项，我才开始给你记功。",
      deletedGoal: "已删除的目标",
      ratioTitle: "交差 / 排了",
      monthLabel: (m) => `${m + 1}月`,
      weekLabel: (w) => `第 ${w} 周`,
      daySub: (wd) => WEEKDAYS_ZH[wd],
      dayLabel: (d, isToday) => (isToday ? "今天" : `${d.getMonth() + 1}/${d.getDate()}`),
    },
    data: {
      importBtn: "导入对话",
      importFileAria: "导入 JSON 对话",
      exportedToast: "对话导出来了，收好。",
      exportFailed: "导出失败，再试一次。",
      fileTooLarge: "文件太大了，不能超过 10 MB。",
      importedToast: "对话导进来了，继续接受检阅。",
      alreadyExistsToast: "这段对话本地早就有了，留着原来的。",
      importFailed: "导入失败，检查下文件再试。",
    },
    researchPrompt: {
      btnLabel: "复制研究提示词",
      btnAria: (title) => `复制研究提示词：${title}`,
      copiedToast: "研究提示词复制好了，赶紧贴去查，别磨叽。",
      copyFailedToast: "复制失败，先允许浏览器访问剪贴板。",
      build: ({ goal, context, title, instructions, rationale, acceptance }) =>
        [
          "请帮我研究下面的问题，并给出可核查、能用于下一步决策的结论。",
          goal && `整体目标：${goal}`,
          context && `所在阶段：${context}`,
          `研究任务：${title}`,
          instructions && `研究范围：${instructions}`,
          rationale && `为什么需要这项研究：${rationale}`,
          acceptance && `完成标准：${acceptance}`,
          "先给出结论，再列出关键证据和可核查的来源链接。说明尚未确认的信息，以及它会怎样影响结论。若无法查证，请明确说明。",
        ]
          .filter(Boolean)
          .join("\n"),
    },
    jobs: {
      splitFailed: "没拆出来",
      planningDay: (isToday) => `正在给你排${isToday ? "今天" : "明天"}要交的差…`,
      splittingStep: (title) => `正在把「${title}」压到一小时以内…`,
      noAiFallback: "没连上 AI，大块关卡先原样给你放上单子，照样得做。",
      splitFallback: "这次没拆开，大块关卡先原样放上单子。",
      openingChapter: (title) => `正在展开「${title}」…`,
      extendingChapter: "正在给你加练关卡…",
      chapterFailed: (reason) => `${reason}。先自己手动把关卡补上。`,
      nextStepFallback: "下一步",
    },
    apiErrors: {
      generateFailed: "生成失败，再试一次。",
      unreadableStream: "结果没读出来，重试。",
      interrupted: "生成半路断了，再点一次。",
      noKickoff: "起步动作没拉出来。",
      coachNoReply: "教练这边卡了一下，别偷懒，再发一次。",
      localAgentNoReply: "本地 Agent 没回上来，重试。",
    },
  },
  en: {
    common: {
      brand: "Frankie Goal",
      back: "Back",
      cancel: "Cancel",
      confirm: "Confirm",
      retry: "Retry",
      undo: "Undo",
      delete: "Delete",
      skip: "Skip",
      close: "Close",
      fold: "Fold",
      unnamed: "Untitled",
      unnamedTask: "Untitled task",
      loading: "Hold on…",
      today: "Today",
      tomorrow: "Tomorrow",
      chapterDefault: "Chapter 1",
      estimatePending: "TBD",
      coachPrefix: "Coach: ",
      userPrefix: "You: ",
      noThanks: "Never mind",
    },
    nav: {
      mainAria: "Main navigation",
      homeAria: "Frankie Goal, home",
      streakTitle: "Consecutive days delivered",
      streak: (days) => `${days}d streak`,
    },
    ai: {
      title: "Settings",
      triggerTitle: "AI engine, model & language settings",
      triggerAria: (engine, model) => `Settings: ${engine}${model ? ` · ${model}` : ""}, English`,
      dialogAria: "AI Coach settings",
      engine: "Engine",
      model: "Model",
      reasoning: "Reasoning",
      reasoningAria: "Reasoning effort",
      language: "Language",
      languageAria: "Interface and coach language",
      defaultModel: "Default",
      cliDefault: "CLI Default",
      customModel: "Custom",
      customModelAria: "Custom model ID",
      customModelPlaceholder: "Model ID (blank for default)",
      decidedByCli: "Set by CLI",
      statusCloud: "Cloud",
      statusLocal: "Local",
      statusMissing: "Missing",
      statusNeedKey: "Add key",
      apiKeyLabel: "OpenRouter API Key",
      apiKeyPlaceholder: "Paste your sk-or-v1-... key",
      apiKeyServerPlaceholder: "Leave blank to use server key",
      apiKeyHint: "Stored only in this browser so you can use the web app online.",
      apiKeyGetLink: "Get key ↗",
      apiKeyShow: "Show key",
      apiKeyHide: "Hide key",
      apiKeyClear: "Clear key",
      openKeyCta: "Add API key →",
      mcpConfig: "MCP config",
      copied: "Copied",
      setupGuide: "Setup guide",
      setupBtn: "Setup",
      guideTitle: (engine) => `Connect ${engine}`,
      guideSubtitle: "Use your existing AI subscription—no API key needed. The coach updates your goals directly via MCP.",
      guideStepInstall: "1. Install CLI (skip if installed)",
      guideStepLogin: "2. Sign in once in Terminal",
      guideStepLoginHint: "Paste in Terminal, press Enter, and finish browser sign-in.",
      guideStepVerify: "3. Verify & connect",
      guideStepVerifyHint: "Come back and click Re-check—we'll switch to it automatically.",
      guideRecheck: "Re-check",
      guideChecking: "Checking…",
      guideTestBtn: "Test connection",
      guideTesting: "Testing…",
      guideInstalled: (ver) => (ver ? `Installed · ${ver}` : "Installed"),
      guideNotFound: "Not found on this Mac yet",
      guideTestOk: (ms) => `Connected (${(ms / 1000).toFixed(1)}s) — ready to roll!`,
      guideTestFailed: "Connection failed—make sure you've signed in via Terminal.",
      guideDocsLink: "Official docs ↗",
      guideCopyCmd: "Copy command",
      guideReadySwitch: (engine) => `${engine} detected and selected!`,
      openSetupCta: "Set up local AI →",
      effort: {
        low: { label: "Low", hint: "Fastest response" },
        medium: { label: "Med", hint: "Balanced speed & depth" },
        high: { label: "High", hint: "Deep reasoning" },
      },
      backends: {
        claude: {
          label: "Claude Code (Local + MCP)",
          shortLabel: "Claude",
          description: "Uses your local claude CLI & MCP to read/write goals directly",
          defaultModelLabel: "CLI Default",
        },
        codex: {
          label: "OpenAI Codex (Local + MCP)",
          shortLabel: "Codex",
          description: "Uses your local codex CLI & MCP to read/write goals directly",
          defaultModelLabel: "CLI Default",
        },
        gemini: {
          label: "Gemini (Antigravity + MCP)",
          shortLabel: "Gemini",
          description: "Runs Gemini + MCP through your local Antigravity (agy) auth",
          defaultModelLabel: "CLI Default",
        },
        openrouter: {
          label: "Built-in API (OpenRouter)",
          shortLabel: "Built-in API",
          description: "Uses server-side OPENROUTER_API_KEY",
          defaultModelLabel: "Default (Flash Lite)",
        },
      },
    },
    coach: {
      panelHeading: "Goal Coach",
      switcherAria: "Switch conversation",
      existingGoals: "Goals",
      halfTalked: "Unfinished",
      newGoalOption: "+ New goal",
      newGoalBtn: "New",
      newGoalTitle: "Hand me a new goal",
      newGoalSubject: "New goal",
      collapseAria: "Collapse chat",
      returnToGoal: "Back to goal",
      collapseBtn: "Collapse",
      contextKindGoal: "Goal",
      contextKindDraft: "Draft",
      contextKindNew: "New",
      contextTitleNew: "New target",
      chatPillGoal: (title) => `Report in: ${title}`,
      chatPillDraft: (title) => `Resume: ${title}`,
      chatPillNew: "Lock in a new goal",
      pillsNavAria: "Switch view",
      pillToday: "Today",
      pillGoals: "Goals",
      pillChat: "Chat",
      welcomeSloganBefore: "Stop talking. ",
      welcomeSloganAccent: "Lock it in",
      welcomeSloganAfter: " now.",
      newGoalSloganBefore: "Another ambition? ",
      newGoalSloganAccent: "Hand it over.",
      newGoalSloganAfter: "",
      landingSub: "Name the target. I set the rules and watch every move. Earn your mercy today—or meet the paddle.",
      openingWelcome: "Sit still and tell me—what are we conquering next? I'll carve the steps; you just follow orders and keep the paddle off you.",
      openingStuck: "Stuck already? Drop the excuses, tell me where it hurts, and I'll walk you through it.",
      openingGoal: "Here to report in—or begging me to lighten your pace?",
      openingDefault: "Sit still and tell me—what are we conquering next?",
      planReadyMessage: "Your roadmap is ready. Look it over—hit “Obey & start” if you're good, or tell me what to adjust.",
      planReadyToast: "Roadmap's ready. Come sign off.",
      viewGoal: "Inspect",
      planGenFailed: "Couldn't carve that out yet. Don't smirk—hit retry.",
      manualCreated: "Goal logged. Don't hold back—give me the details so I can keep you on a short leash.",
      launcherToFloat: "Back to half-view",
      launcherToStage: "Expand full chat",
      launcherToOpen: "Summon coach",
      whyPrefix: "Listen up—why this path: ",
    },
    intake: {
      examples: [
        "e.g. Play a full guitar piece in 3 months",
        "e.g. Read 30 min daily, finish 5 books",
        "e.g. Ship a personal portfolio site in 2 weeks",
      ],
      logAria: "Conversation with coach",
      generating: "Setting your rules & carving the path…",
      replying: "Coach is answering…",
      streamingAria: "Live roadmap preview",
      streamingLabel: "Writing your orders—stay put…",
      expandTitle: "Open full conversation",
      noReplyYet: "That dropped—don't try sneaking away.",
      retryReply: "Ask again",
      fallbackReplyError: "Line cut out—don't get cocky. Your message is saved; hit retry.",
      proposalAria: "Schedule change proposal",
      proposalFallbackTitle: "Reschedule",
      proposalMove: (from, to) => `Move from ${from} to ${to}`,
      proposalConfirm: "Approve move",
      proposalDismiss: "Forget it",
      proposalStale: "That offer expired. Ask me again if you still want to move it.",
      proposalMoved: (date) => `Fine—moved to ${date}. Stall again and you're getting double.`,
      proposalRestored: (date) => `Back on ${date}. That's more like it.`,
      proposalUndoFailed: "Task changed—can't undo it now. Just do it.",
      resetAria: "Reset goal proposal",
      resetQuestion: (goal) => `Send “${goal}” all the way back to Chapter 1?`,
      resetNote: "Progress and scheduled tasks will reset; your breakdown and chat stay on record.",
      resetConfirm: "Yes, start over",
      resetDone: "Back to Chapter 1. Stay sharp this time.",
      briefGoalLabel: "Target",
      briefContextLabel: "Facts & constraints",
      briefSave: "Lock edits",
      briefGenerate: "Lock in & break down",
      briefEdit: "Tweak it",
      briefLockedMsg: "I've locked in your target. Confirm below—no stalling.",
      startPlanBtn: "Obey & start",
      inputAriaReply: "Reply to coach",
      inputAriaGoal: "State your goal",
      placeholderGoal: "Report in, or beg for a tweak…",
      placeholderReply: "Answer straight, no dodging…",
      sendAria: "Send to coach",
      manualCreate: "Build manually",
      scrollLatestLabel: "Latest",
      scrollLatestAria: "Jump to latest message",
    },
    paddle: {
      stampQuips: [
        "Good. You earned a pass from the paddle.",
        "Done like you were told. The paddle rests—for now.",
        "G♥AL: Only obedient ones get to cross this off.",
        "Smart choice. Don't make me chase you on the next one.",
      ],
    },
    today: {
      title: "Today",
      emptyTitle: "Nothing on Today yet",
      emptySub: "Head to Goals and hit “Obey & start”—otherwise I've got nothing to hold you to.",
      pickGoalBtn: "Pick a goal →",
      newGoalBtn: "New goal",
      doneCount: (done, total) => `${done}/${total} done`,
      progressAria: "Today's progress",
      weekdays: WEEKDAYS_EN,
      formatDate: (d) => `${MONTHS_EN[d.getMonth()]} ${d.getDate()}`,
      allDoneHeadline: "Today's list is clean. Good job—the paddle stays on the wall tonight.",
      streakDays: (days) => `Day ${days} straight delivering on cue.`,
      moreBtn: "I can take more",
      moreBtnInline: "I'm not done—give me another",
      schedulingNext: "Lining up the next one…",
      scheduleNextFailed: "Couldn't pull the next task. Don't celebrate—retry.",
      nothingToday: "Nothing left for you today. Enjoy the breather.",
      tomorrowHeading: "Tomorrow",
      tomorrowCount: (count) => `${count} locked in—no escaping`,
      kickoffKicker: "5 min · Obey the first move",
      kickoffDefaultTitle: "Quick start",
      kickoffTimerAria: "Kickoff countdown",
      kickoffTimeUp: "Time's up. Warm-up's over—stop stalling and finish the real thing now.",
      kickoffLeave: "Back to list",
      kickoffCancel: "I'm bailing",
      kickoffFinish: "Started—now finish it",
      kickoffFinishedRemark: (title) => `“${title}” is rolling. Good—stay hot, finish the whole thing, and report back.`,
      kickoffCanceledRemark: (title) => `Backing out of “${title}” already? I'm keeping score. Pull yourself together and get back here.`,
      kickoffFallbackAction: "Stop staring. Open what this task needs and write the very first concrete line right now.",
      passKicker: "Inspection",
      passQuestionOutcome: (outcome) => `${outcome}—for real? Don't bluff me.`,
      passQuestionTitle: (title) => `Really conquered “${title}”?`,
      passConfirm: "Passed — inspect",
      passNotYet: "Not yet — drill harder",
      passStamp: "Inspection passed. You've got spine—the paddle lets you off.",
    },
    dayList: {
      listAria: (date) => `List for ${date}`,
      activeFocusAria: "Kickoff active",
      completeAria: (title) => `Complete ${title}`,
      habitRatioTitle: "Done / Required",
      startedBadge: "In motion",
      carriedBadge: "Overdue",
      skippedBadge: "Skipped—owed later",
      kickoffBtnTitle: "Stop stalling—do a 5-minute kickoff",
      kickoffResume: "Back to timer",
      kickoffPreparing: "Prepping…",
      kickoffStart: "5-min start",
      skipRestoreTitle: "Restore this session",
      skipTitle: "Skip this run—tacked onto the end",
      skipUndo: "Undo skip",
      skipRestoredRemark: (title) => `“${title}” is back on. Good call.`,
      skippedRemark: (title) => `Fine—skipping “${title}” once. You still owe it at the end.`,
      unscheduleAria: (title) => `Unschedule ${title}`,
      unscheduleTitle: "Pull off today",
      unscheduledRemark: (title) => `Pulled “${title}” off today. Don't think you're off the hook.`,
      restoredRemark: (title) => `Put “${title}” right back on your list. Get to it.`,
      restoreFailedRemark: (title) => `The list moved on—couldn't put “${title}” back.`,
      uncheckedRemark: (title) => `Unchecked “${title}”? Good—do it properly before crossing it off.`,
      finishingStreak: (days) => `Day ${days} straight delivering. The paddle's out of work tonight.`,
      finishingDay: "Today's slate, wiped clean. Look how well you behave.",
      stalePrompt: (count) => `${count} overdue for days—planning to play dead forever?`,
      staleKeep: "Keep & pay up",
      staleDiscard: "Drop them",
    },
    autoDay: {
      restDay: (isToday) => `${isToday ? "Today" : "Tomorrow"} is a rest day. Lucky you—the paddle stays on the wall.`,
      planAnyway: "Work me anyway",
      planningFallback: (label) => `Lining up ${label ?? "today"}'s orders…`,
    },
    goals: {
      title: "Goals",
      subtitle: "Step in for inspection, or hand me a new target to enforce.",
      newGoalBtn: "New goal",
      states: {
        chat: "Half-talked",
        ready: "Pending",
        active: "On leash",
        done: "Cleared",
        skipped: "Skipped",
      },
      todayLeft: (count) => `${count} owed today`,
      todayDone: "Delivered today",
      todayScheduled: "Scheduled today",
      clickToStart: "Open to sign off—stop staring",
      clickToContinue: "Open to finish talking",
      exportAria: (title) => `Export ${title}`,
      exportTitle: "Export chat",
      deleteAria: (title) => `Delete ${title}`,
      deletedGoalToast: (title) => `Wiped “${title}” and its chat. Giving up already?`,
      restoredGoalToast: (title) => `Brought “${title}” back. Glad you've still got nerve.`,
      deletedDraftToast: "Cleared that half-finished chat.",
      emptyTitle: "Zero goals. Planning to coast forever?",
      emptySub: "Give me one target and I'll carve out your first 5-minute move in under a minute.",
      createFirstBtn: "Set your first goal",
      historyLabel: "Track record",
    },
    plan: {
      chapterTag: (current, total, title) => `Ch. ${current}${total > 1 ? `/${total}` : ""} · ${title}`,
      ctaTitle: "Your rules are written. Sign off to put them on Today.",
      ctaSub: "Inspect the checkpoints below—negotiate with me anytime if you want a tweak.",
      startBtn: "Obey & start",
      adjustBtn: "Negotiate",
      restartBtn: "Reset & retry",
      goTodayPass: "Go to Today for inspection",
      goTodayWork: "Go deliver Today",
      chatWithCoach: "Talk to coach",
      whyThisPath: "Why this path?",
      splittingStatus: "Slicing into under-1h pieces—hold still…",
      addStepAria: "Add checkpoint",
      addStepMorePlaceholder: "Add another checkpoint",
      addStepFirstPlaceholder: "First checkpoint, e.g. “List portfolio pieces”",
      plannedDoneTitle: "Delivered today",
      plannedTitle: "On your schedule—no dodging",
      whyStepPrefix: "Why this matters: ",
      kickoffPrefix: "5-min start: ",
      stepDecompose: "Break down",
      stepOpen: "Expand",
      stepClose: "Fold",
      stepDig: "Dig",
      stepsUnit: "steps",
      exportSummary: "Summary",
      exportRecurring: "Recurring",
      exportPhase: "Chapter",
      exportCopy: "Copy as Markdown",
      exportCopied: "Copied",
      exportDownload: "Save JSON",
      exportKickoff: "5-min start",
      exportCopiedToast: "Roadmap copied. Now actually do it.",
      exportCopyFailed: "Copy failed—grant clipboard permission and retry.",
      exportDownloadedToast: "Roadmap exported. Don't let it collect dust.",
      stats: {
        sheetAria: "Goal ledger",
        checkpoints: "Checkpoints",
        effortLeft: "Work owed",
        ofBrokenDown: (value, unit) => `of ${value} ${unit} mapped`,
        timeline: "Timeline",
        daysUnit: "days",
        activeDays: (days) => `${days} active`,
        repeats: "Drills",
        repeatsUnit: "",
        taskMixAria: "Task mix",
        hoursUnit: "h",
        minutesUnit: "min",
      },
    },
    chapters: {
      listAria: "Chapters",
      subStepsAria: (title) => `${title}: breakdown`,
      oneSittingNote: (minutes) => `One sitting (≤${minutes} min). Goes straight onto Today—no splitting excuses.`,
      clearedAria: "Conquered",
      skippedBadge: "Skipped",
      daysPassed: (days) => `Cleared in ${days}d`,
      passedBadge: "Cleared",
      checkpointsAria: "Checkpoints",
      skipChapter: "Skip chapter",
      skipChapterConfirm: (title) => `Really skipping “${title}”? I'm noting that down.`,
      reopenChapter: "Reopen chapter",
      allDone: "All chapters cleared. Fully trained. Paddle retired.",
      allSkippedTitle: "Skipped every single chapter, huh?",
      allSkippedSub: "Reopen any chapter above, or own up and restart from Chapter 1.",
      progressDays: (days) => `${days}d in`,
      progressJustStarted: "Just started",
      progressEstimated: (days) => ` · ~${days}d`,
      progressCheckpoints: (cleared, total) => `${cleared}/${total} checkpoints`,
    },
    history: {
      defaultLabel: "Track record",
      empty: "Spotless record—not a single delivery yet. Cross off your first item to start earning credit.",
      deletedGoal: "Deleted goal",
      ratioTitle: "Done / Scheduled",
      monthLabel: (m) => MONTHS_EN[m],
      weekLabel: (w) => `Week ${w}`,
      daySub: (wd) => WEEKDAYS_EN[wd],
      dayLabel: (d, isToday) => (isToday ? "Today" : `${MONTHS_EN[d.getMonth()]} ${d.getDate()}`),
    },
    data: {
      importBtn: "Import chat",
      importFileAria: "Import JSON conversation",
      exportedToast: "Chat exported. Keep it safe.",
      exportFailed: "Export failed—try again.",
      fileTooLarge: "File too large (max 10 MB).",
      importedToast: "Chat imported. Back under inspection.",
      alreadyExistsToast: "Already on this machine—kept your local copy.",
      importFailed: "Import failed—check the file and retry.",
    },
    researchPrompt: {
      btnLabel: "Copy research prompt",
      btnAria: (title) => `Copy research prompt: ${title}`,
      copiedToast: "Research prompt copied. Go get the answers—don't drag your feet.",
      copyFailedToast: "Copy failed—allow clipboard access first.",
      build: ({ goal, context, title, instructions, rationale, acceptance }) =>
        [
          "Research the question below and give me a verifiable conclusion I can act on right away.",
          goal && `Overall goal: ${goal}`,
          context && `Stage: ${context}`,
          `Research task: ${title}`,
          instructions && `Scope: ${instructions}`,
          rationale && `Why this matters: ${rationale}`,
          acceptance && `Done when: ${acceptance}`,
          "Lead with the verdict, then cite key evidence and verifiable sources. Call out any unknowns and how they affect the call. If something cannot be verified, say so plainly.",
        ]
          .filter(Boolean)
          .join("\n"),
    },
    jobs: {
      splitFailed: "Couldn't split",
      planningDay: (isToday) => `Lining up ${isToday ? "today" : "tomorrow"}'s orders…`,
      splittingStep: (title) => `Slicing “${title}” under an hour…`,
      noAiFallback: "AI isn't connected—putting the big step on your list as-is. Do it anyway.",
      splitFallback: "Couldn't split that piece—putting it on your list as-is.",
      openingChapter: (title) => `Unlocking “${title}”…`,
      extendingChapter: "Adding extra drills…",
      chapterFailed: (reason) => `${reason}. Add a checkpoint manually in the meantime.`,
      nextStepFallback: "Next step",
    },
    apiErrors: {
      generateFailed: "Generation failed—try again.",
      unreadableStream: "Couldn't read the response—retry.",
      interrupted: "Generation cut off—try again.",
      noKickoff: "Couldn't generate a kickoff move.",
      coachNoReply: "Coach glitched for a second—don't slack off, send it again.",
      localAgentNoReply: "Local agent didn't answer—try again.",
    },
  },
};

export function getCopy(language: Language): Copy {
  return COPY[language === "en" ? "en" : "zh"];
}
