'use client';

import React, { useMemo, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';
import type { ScheduleItem, TaskCategory } from '@/types/schedule';
import {
  CATEGORIES,
  CATEGORY_META,
  formatMinutesLabel,
  isValidTimeRange,
  timeToMinutes,
} from '@/lib/schedule-utils';

interface TimeStatsCardProps {
  title: string;
  items: ScheduleItem[];
  collapsible?: boolean;
  defaultExpanded?: boolean;
  className?: string;
}

export function TimeStatsCard({
  title,
  items,
  collapsible = false,
  defaultExpanded = true,
  className = '',
}: TimeStatsCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [scope, setScope] = useState<'all' | 'done'>('all');

  const stats = useMemo(() => {
    const minutesByCategory: Record<TaskCategory, number> = {
      study: 0,
      creative: 0,
      exercise: 0,
      relax: 0,
      entertainment: 0,
    };

    let totalMinutes = 0;

    for (const item of items) {
      if (scope === 'done' && item.status !== 'done') continue;
      if (!isValidTimeRange(item.startTime, item.endTime)) continue;
      const mins = timeToMinutes(item.endTime) - timeToMinutes(item.startTime);
      if (mins <= 0) continue;
      if (item.category in minutesByCategory) {
        minutesByCategory[item.category] += mins;
      }
      totalMinutes += mins;
    }

    return { minutesByCategory, totalMinutes };
  }, [items, scope]);

  const isExpanded = collapsible ? expanded : true;

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4">
        <button
          type="button"
          onClick={() => collapsible && setExpanded((v) => !v)}
          className={`flex min-w-0 flex-1 items-center gap-2 text-left ${
            collapsible ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-600">
            <BarChart3 className="size-3.5" />
          </div>
          <span className="shrink-0 text-xs font-semibold text-zinc-800">{title}</span>
          <span className="font-mono text-xs font-medium text-zinc-500 tabular-nums">
            共 {formatMinutesLabel(stats.totalMinutes)}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Scope Toggle */}
          <div className="flex items-center rounded-md border border-zinc-200/80 bg-zinc-50 p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                scope === 'all'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-700'
              }`}
            >
              全部
            </button>
            <button
              type="button"
              onClick={() => setScope('done')}
              className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                scope === 'done'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-700'
              }`}
            >
              已完成
            </button>
          </div>

          {collapsible && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? '收起统计' : '展开统计'}
              className="flex size-6 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
            >
              {expanded ? (
                <ChevronUp className="size-4" />
              ) : (
                <ChevronDown className="size-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Stacked Bar + 5-Category Breakdown */}
      {isExpanded && (
        <div className="border-t border-zinc-100 px-3.5 pt-2.5 pb-3 sm:px-4">
          {/* Proportion Bar */}
          <div className="mb-3 flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-100">
            {stats.totalMinutes > 0 &&
              CATEGORIES.map((cat) => {
                const mins = stats.minutesByCategory[cat];
                if (mins <= 0) return null;
                const pct = (mins / stats.totalMinutes) * 100;
                const meta = CATEGORY_META[cat];
                return (
                  <div
                    key={cat}
                    style={{ width: `${pct}%` }}
                    className={`h-full transition-all duration-300 ${meta.accent}`}
                    title={`${meta.label}：${formatMinutesLabel(mins)} (${Math.round(pct)}%)`}
                  />
                );
              })}
          </div>

          {/* Category Cards */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 sm:gap-2">
            {CATEGORIES.map((cat) => {
              const meta = CATEGORY_META[cat];
              const mins = stats.minutesByCategory[cat];
              const pct =
                stats.totalMinutes > 0
                  ? Math.round((mins / stats.totalMinutes) * 100)
                  : 0;
              return (
                <div
                  key={cat}
                  title={`${meta.label}：${meta.hint}`}
                  className={`flex flex-col rounded-xl border px-2.5 py-2 transition-colors ${
                    mins > 0
                      ? `${meta.bg} ${meta.border}`
                      : 'border-zinc-100 bg-zinc-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-700">
                      <span className={`size-2 rounded-full ${meta.dot}`} />
                      {meta.label}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                    {formatMinutesLabel(mins)}
                  </div>
                  <span className="mt-0.5 truncate text-[10px] text-zinc-400">
                    {meta.hint}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
