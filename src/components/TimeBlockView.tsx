"use client";

import { useMemo, useState } from "react";
import {
  eachDayOfInterval,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfDay,
  format,
  getISOWeek,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
} from "date-fns";
import { ChevronRight, Pencil } from "lucide-react";
import type { DateRange, EditableTimeBlock, TimeBlockContent, ViewMode } from "@/types/time";
import { useMetadata, useStore, useStoreActions } from "@/lib/store";
import { generateBlockId } from "@/lib/block-utils";
import { localDate } from "@/lib/goal-data";
import { THEME, TagColor } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { TimeBlockDialog } from "./TimeBlockDialog";

/**
 * The calendar as one tree: quarter → month → week → day.
 * Hierarchy is carried by type size and indentation, not by separate panels.
 * Only the branch containing today starts open; everything else is one click away.
 */

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

interface Node {
  level: ViewMode;
  key: string;
  start: Date; // full period, for identity and the edit dialog
  end: Date;
  days: Date[]; // days of this node inside the visible range
  children: Node[];
}

function group<T>(items: T[], keyOf: (t: T) => string) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = keyOf(item);
    map.set(k, [...(map.get(k) ?? []), item]);
  }
  return [...map.values()];
}

function buildTree(range: DateRange): Node[] {
  const days = eachDayOfInterval({ start: startOfDay(range.from), end: startOfDay(range.to) });
  return group(days, (d) => format(startOfQuarter(d), "yyyyMMdd")).map((qDays) => ({
    level: "season" as const,
    key: `q-${format(startOfQuarter(qDays[0]), "yyyyMMdd")}`,
    start: startOfQuarter(qDays[0]),
    end: endOfQuarter(qDays[0]),
    days: qDays,
    children: group(qDays, (d) => format(startOfMonth(d), "yyyyMMdd")).map((mDays) => ({
      level: "month" as const,
      key: `m-${format(startOfMonth(mDays[0]), "yyyyMMdd")}`,
      start: startOfMonth(mDays[0]),
      end: endOfMonth(mDays[0]),
      days: mDays,
      // A week that crosses a month boundary appears under both months, each with its own days.
      children: group(mDays, (d) => format(startOfWeek(d, { weekStartsOn: 1 }), "yyyyMMdd")).map((wDays) => ({
        level: "week" as const,
        key: `w-${format(startOfMonth(mDays[0]), "yyyyMM")}-${format(startOfWeek(wDays[0], { weekStartsOn: 1 }), "yyyyMMdd")}`,
        start: startOfWeek(wDays[0], { weekStartsOn: 1 }),
        end: endOfWeek(wDays[0], { weekStartsOn: 1 }),
        days: wDays,
        children: wDays.map((d) => ({
          level: "day" as const,
          key: `d-${format(d, "yyyyMMdd")}`,
          start: startOfDay(d),
          end: endOfDay(d),
          days: [d],
          children: [],
        })),
      })),
    })),
  }));
}

function label(node: Node) {
  const d = node.days[0];
  switch (node.level) {
    case "season":
      return `${format(node.start, "yyyy")} Q${Math.floor(node.start.getMonth() / 3) + 1}`;
    case "month":
      return `${node.start.getMonth() + 1}月`;
    case "week":
      return `第 ${getISOWeek(node.start)} 周`;
    case "day":
      return `${d.getDate()}`;
  }
}

function emptyContent(id: string): TimeBlockContent {
  return { id, title: "", notes: "", tags: [], status: "todo", createdAt: new Date(), updatedAt: new Date() };
}

const STYLE: Record<ViewMode, { row: string; label: string; indent: string }> = {
  season: { row: "py-2", label: "text-2xl font-extrabold tracking-tight", indent: "" },
  month: { row: "py-2", label: "text-lg font-bold", indent: "ml-2 pl-5" },
  week: { row: "py-1.5", label: "text-sm font-semibold", indent: "ml-1 pl-5" },
  day: { row: "py-1", label: "text-sm tabular-nums", indent: "ml-1 pl-5" },
};

export function TimeBlockView({ dateRange }: TimeBlockViewProps) {
  const metadata = useMetadata();
  const tasks = useStore((s) => s.tasks);
  const plans = useStore((s) => s.plans);
  const toggleTask = useStore((s) => s.toggleTask);
  const { updateBlockMetadata } = useStoreActions();
  const tree = useMemo(() => buildTree(dateRange), [dateRange]);
  const today = startOfDay(new Date()).getTime();

  // Open the branch that contains today; otherwise the first branch.
  const [open, setOpen] = useState<Set<string>>(() => {
    const keys = new Set<string>();
    const walk = (nodes: Node[]): boolean => {
      for (const n of nodes) {
        if (n.days.some((d) => d.getTime() === today) && (walk(n.children) || true)) {
          keys.add(n.key);
          return true;
        }
      }
      return false;
    };
    if (!walk(tree) && tree[0]) {
      keys.add(tree[0].key);
      if (tree[0].children[0]) keys.add(tree[0].children[0].key);
    }
    return keys;
  });
  const [editing, setEditing] = useState<EditableTimeBlock | null>(null);

  const toggle = (key: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  function blockOf(node: Node): EditableTimeBlock {
    const id = generateBlockId({ level: node.level, date: node.start, indices: {} });
    return {
      id,
      date: node.start,
      startDateTime: node.start,
      endDateTime: node.end,
      label: label(node),
      seasonIndex: Math.floor(node.start.getMonth() / 3),
      monthIndex: node.start.getMonth(),
      content: metadata[id] ?? emptyContent(id),
    };
  }

  function stepTitle(planId: string, stepId: string) {
    return plans.find((p) => p.id === planId)?.phases.flatMap((p) => p.steps).find((s) => s.id === stepId)?.title;
  }

  function render(node: Node) {
    const block = blockOf(node);
    const content = metadata[block.id];
    const dates = new Set(node.days.map(localDate));
    const inside = tasks.filter((t) => dates.has(t.date));
    const done = inside.filter((t) => t.done).length;
    const isNow = node.start.getTime() <= Date.now() && Date.now() <= node.end.getTime();
    const isPast = node.end.getTime() < today;
    const isOpen = open.has(node.key);
    const hasChildren = node.children.length > 0;
    const tag = content?.tags[0]?.split(":")[0] as TagColor | undefined;
    const s = STYLE[node.level];
    const d = node.days[0];
    const range =
      node.level === "week"
        ? `${format(node.days[0], "M/d")}–${format(node.days[node.days.length - 1], "M/d")}`
        : node.level === "day"
          ? `周${WEEK[d.getDay()]}`
          : "";

    return (
      <li key={node.key} className={cn(s.indent, node.level !== "season" && "border-l border-ink/10")}>
        <div
          className={cn(
            "group flex items-baseline gap-3 rounded-lg -mx-2 px-2 hover:bg-white/70",
            s.row,
            isPast && !isNow && "opacity-45",
          )}
        >
          <button
            type="button"
            onClick={() => (hasChildren ? toggle(node.key) : setEditing(block))}
            aria-expanded={hasChildren ? isOpen : undefined}
            className="flex min-w-0 flex-1 items-baseline gap-3 text-left"
          >
            {hasChildren && (
              <ChevronRight
                size={14}
                aria-hidden="true"
                className={cn("shrink-0 self-center text-muted-foreground transition-transform", isOpen && "rotate-90")}
              />
            )}
            <span className={cn(s.label, isNow && "text-paddle")}>{label(node)}</span>
            {range && <span className={cn("shrink-0 text-xs tabular-nums", isNow ? "font-semibold text-paddle" : "text-muted-foreground")}>{isNow && node.level === "day" ? "今天" : range}</span>}
            {tag && <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 self-center rounded-full", THEME.tags.colors[tag]?.bg, THEME.tags.colors[tag]?.border, "border")} />}
            {content?.title && <span className="min-w-0 truncate text-sm text-ink/80">{content.title}</span>}
            {content?.notes && !content.title && <span className="truncate text-sm text-muted-foreground">{content.notes.split("\n")[0]}</span>}
          </button>
          {inside.length > 0 && (
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title={`${done}/${inside.length} 已完成`}>
              {done}/{inside.length}
            </span>
          )}
          <button
            type="button"
            aria-label={`编辑 ${label(node)}`}
            title="写点什么"
            onClick={() => setEditing(block)}
            className="shrink-0 self-center rounded p-1 text-muted-foreground opacity-0 hover:text-ink group-hover:opacity-100 focus:opacity-100"
          >
            <Pencil size={13} />
          </button>
        </div>

        {node.level === "day" && inside.length > 0 && (
          <ul className="mb-1 ml-1 space-y-0.5 pl-4">
            {inside.map((t) => {
              const title = t.title || stepTitle(t.planId, t.stepId) || "未命名行动";
              return (
                <li key={t.id}>
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <input type="checkbox" checked={t.done} disabled={t.skipped} onChange={() => toggleTask(t.id)} className="h-3 w-3 accent-[#D7282F]" aria-label={`完成 ${title}`} />
                    <span className={t.done || t.skipped ? "text-muted-foreground line-through" : ""}>{t.kind === "occurrence" ? "↻ " : t.kind === "milestone" ? "◆ " : ""}{title}</span>
                    {t.minutes ? <span className="tabular-nums text-muted-foreground">{t.minutes}′</span> : null}
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        {hasChildren && isOpen && <ul className="pb-1">{node.children.map(render)}</ul>}
      </li>
    );
  }

  return (
    <>
      <ul className="space-y-4">{tree.map(render)}</ul>
      {editing && (
        <TimeBlockDialog
          key={editing.id}
          block={editing}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          onSave={(edited) =>
            updateBlockMetadata(edited.id, { ...edited.content, updatedAt: new Date() })
          }
        />
      )}
    </>
  );
}

interface TimeBlockViewProps {
  dateRange: DateRange;
}
