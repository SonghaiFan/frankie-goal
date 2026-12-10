import { completeJson, errorResponse, isText, object, quickCompletion, resolveOpenRouterApiKey, string } from "@/features/goals/server/ai";
import type { FocusRequest } from "@/features/goals/day-client";

const schema = object({ action: string });

export async function POST(request: Request) {
  let task: FocusRequest;
  try {
    task = await request.json();
    if (!task || !isText(task.title) || !task.title.trim() ||
        !isText(task.description, 5000) || typeof task.started !== "boolean") throw new Error();
  } catch {
    return Response.json({ error: "请求格式无效" }, { status: 400 });
  }

  const isEn = task.language === "en";
  const prompt = isEn
    ? `Give one smallest concrete kickoff action for the task below that can be finished in 5 minutes or less, written as ONE crisp English sentence.
Task data: ${JSON.stringify(task)}
Use only tools, materials, and constraints already mentioned. Shrink the scope to one visible output (e.g. instead of "collect 10 examples", say "open the source and log the first matching example with its link and one-line note").
If the task is already started, pick up with one tiny next piece without assuming how much is done.`
    : `给下面的任务提取一个 5 分钟内能做完的最小启动动作，用一句简体中文描述。
任务数据：${JSON.stringify(task)}
只使用任务已有的工具、材料与约束。把数量缩小到一个可见成果：例如原任务是「在 V2EX 上搜索并记录 10 个开发者吐槽」，起步动作是「在 V2EX 搜一个关键词，把第一条相关吐槽的链接和一句摘要记进表格」。
如果任务已经开始，从现有记录接着做一小项，别假定已经完成了多少。启动动作只是整项任务的第一步。`;
  try {
    const result = await completeJson<{ action: string }>(
      prompt,
      schema,
      "focus",
      AbortSignal.any([request.signal, AbortSignal.timeout(4_000)]),
      { ...quickCompletion, apiKey: resolveOpenRouterApiKey(request) },
    );
    if (!result || !isText(result.action, 300) || !result.action.trim()) throw new Error("没有生成起步动作");
    return Response.json({ action: result.action.trim() });
  } catch (error) {
    return errorResponse(error);
  }
}
