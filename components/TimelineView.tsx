'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Lock } from 'lucide-react';
import type { ScheduleItem, UserPreferences } from '@/types/schedule';
import {
  CATEGORIES,
  CATEGORY_META,
  computeTimelineLayout,
  formatDuration,
  minutesToTime,
  pad2,
  timeToMinutes,
} from '@/lib/schedule-utils';

const HOUR_HEIGHT = 64; // px per hour => 24 * 64 = 1536px
const HOURS = Array.from({ length: 24 }, (_, i) => i);

interface TimelineViewProps {
  selectedDate: string;
  todayDate: string;
  items: ScheduleItem[];
  preferences: UserPreferences;
  onToggleStatus: (id: string) => void;
  onSelectItem: (item: ScheduleItem) => void;
  onClickEmptySlot: (startTime: string, endTime: string) => void;
}

export function TimelineView({
  selectedDate,
  todayDate,
  items,
  preferences,
  onToggleStatus,
  onSelectItem,
  onClickEmptySlot,
}: TimelineViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasAutoScrolledRef = useRef(false);
  const [nowMinutes, setNowMinutes] = useState<number | null>(null);

  const isToday = Boolean(todayDate && selectedDate === todayDate);

  // Keep current time indicator live
  useEffect(() => {
    const updateNow = () => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    };
    updateNow();
    const timer = window.setInterval(updateNow, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-scroll to wakeTime (or current time) once on initial mount
  useEffect(() => {
    if (hasAutoScrolledRef.current) return;
    hasAutoScrolledRef.current = true;
    const wakeMins = timeToMinutes(preferences.wakeTime);
    const targetMins = Math.max(0, wakeMins - 45);
    const scrollTop = (targetMins / 60) * HOUR_HEIGHT;
    window.scrollTo({ top: scrollTop, behavior: 'auto' });
  }, [preferences.wakeTime]);

  const positioned = useMemo(
    () => computeTimelineLayout(items, HOUR_HEIGHT),
    [items]
  );

  const wakeTopPx = (timeToMinutes(preferences.wakeTime) / 60) * HOUR_HEIGHT;
  const sleepTopPx = (timeToMinutes(preferences.sleepTime) / 60) * HOUR_HEIGHT;
  const totalHeightPx = 24 * HOUR_HEIGHT;

  return (
    <div className="mx-auto w-full max-w-4xl px-2 pt-3 pb-36 sm:px-6 sm:pt-4">
      {/* Category Legend & Quick Summary */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            return (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500"
              >
                <span className={`size-2 rounded-full ${meta.dot}`} />
                {meta.label}
              </span>
            );
          })}
        </div>
        <span className="text-[11px] text-zinc-400 tabular-nums">
          作息 {preferences.wakeTime}–{preferences.sleepTime} · 缓冲 {preferences.bufferMinutes}m
        </span>
      </div>

      {/* Main Timeline Surface */}
      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <div className="relative flex" style={{ height: `${totalHeightPx}px` }}>
          {/* Left Time Gutter */}
          <div className="w-13 shrink-0 select-none border-r border-zinc-100 bg-zinc-50/40 sm:w-16">
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="relative pr-2 text-right sm:pr-3"
                style={{ height: `${HOUR_HEIGHT}px` }}
              >
                <span className="relative -top-2 font-mono text-[10px] font-medium text-zinc-400 tabular-nums sm:text-[11px]">
                  {hour === 0 ? '' : `${pad2(hour)}:00`}
                </span>
              </div>
            ))}
          </div>

          {/* Right Schedule Canvas */}
          <div className="relative flex-1">
            {/* Sleep Hours Subtle Shading */}
            {wakeTopPx > 0 && (
              <div
                className="pointer-events-none absolute inset-x-0 top-0 bg-zinc-100/55"
                style={{ height: `${wakeTopPx}px` }}
              />
            )}
            {sleepTopPx < totalHeightPx && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-zinc-100/55"
                style={{ top: `${sleepTopPx}px` }}
              />
            )}

            {/* Hour Grid Lines & Clickable Slots */}
            {HOURS.map((hour) => {
              const slotStart = `${pad2(hour)}:00`;
              const slotEnd = minutesToTime(Math.min((hour + 1) * 60, 24 * 60));
              return (
                <div
                  key={hour}
                  onClick={() => onClickEmptySlot(slotStart, slotEnd)}
                  className="group relative cursor-pointer border-b border-zinc-100 transition-colors hover:bg-zinc-50/70"
                  style={{ height: `${HOUR_HEIGHT}px` }}
                  title={`点击在 ${slotStart} 添加日程`}
                >
                  {/* Half-hour faint dashed guide */}
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-zinc-100/80" />
                </div>
              );
            })}

            {/* Current Time Indicator */}
            {isToday && nowMinutes !== null && (
              <div
                className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT}px` }}
              >
                <div className="-ml-1.5 size-2.5 rounded-full bg-red-500 ring-2 ring-white" />
                <div className="h-[1.5px] flex-1 bg-red-500/85" />
              </div>
            )}

            {/* Schedule Cards Layer */}
            <div className="pointer-events-none absolute inset-0 px-1.5 sm:px-2.5">
              {positioned.map(({ item, topPx, heightPx, column, totalColumns }) => {
                const meta = CATEGORY_META[item.category];
                const isDone = item.status === 'done';
                const isCompact = heightPx < 46;
                const widthPercent = 100 / totalColumns;
                const leftPercent = column * widthPercent;

                return (
                  <div
                    key={item.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectItem(item);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectItem(item);
                      }
                    }}
                    style={{
                      top: `${topPx + 1}px`,
                      height: `${Math.max(heightPx - 2, 26)}px`,
                      left: `calc(${leftPercent}% + 2px)`,
                      width: `calc(${widthPercent}% - 4px)`,
                    }}
                    className={`pointer-events-auto group absolute z-10 flex cursor-pointer overflow-hidden rounded-lg border text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-zinc-900/20 focus-visible:outline-none ${
                      item.isUnplanned ? 'border-dashed' : ''
                    } ${
                      isDone
                        ? 'border-zinc-200/80 bg-zinc-100/85 text-zinc-400 hover:bg-zinc-100'
                        : `${meta.bg} ${meta.bgHover} ${meta.border} shadow-[0_1px_2px_rgba(0,0,0,0.03)]`
                    }`}
                  >
                    {/* Left Category Accent Strip */}
                    <div
                      className={`w-1 shrink-0 ${
                        isDone ? 'bg-zinc-300' : meta.accent
                      }`}
                    />

                    {/* Card Content */}
                    <div
                      className={`flex min-w-0 flex-1 items-start gap-2 ${
                        isCompact ? 'px-2 py-1' : 'px-2.5 py-1.5 sm:px-3 sm:py-2'
                      }`}
                    >
                      {/* Checkbox for todo/done */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleStatus(item.id);
                        }}
                        aria-label={isDone ? '标记为未完成' : '标记为已完成'}
                        className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                          isDone
                            ? 'border-zinc-400 bg-zinc-400 text-white'
                            : 'border-zinc-400/60 bg-white/80 text-transparent hover:border-zinc-600'
                        }`}
                      >
                        <Check className="size-3 stroke-[2.75]" />
                      </button>

                      {/* Text Body */}
                      <div className="min-w-0 flex-1">
                        {isCompact ? (
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`truncate text-xs font-medium ${
                                isDone ? 'text-zinc-400 line-through' : meta.text
                              }`}
                            >
                              {item.title}
                            </span>
                            <span
                              className={`shrink-0 font-mono text-[10px] tabular-nums ${
                                isDone ? 'text-zinc-400' : meta.subtext
                              }`}
                            >
                              {item.startTime}–{item.endTime}
                            </span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-1.5 pr-4">
                              <span
                                className={`truncate text-xs font-semibold leading-snug sm:text-[13px] ${
                                  isDone ? 'text-zinc-400 line-through' : meta.text
                                }`}
                              >
                                {item.title}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span
                                className={`font-mono text-[11px] tabular-nums ${
                                  isDone ? 'text-zinc-400' : meta.subtext
                                }`}
                              >
                                {item.startTime}–{item.endTime}
                              </span>
                              <span
                                className={`text-[10px] ${
                                  isDone ? 'text-zinc-400' : meta.subtext
                                }`}
                              >
                                {formatDuration(item.startTime, item.endTime)}
                              </span>
                              <span
                                className={`hidden rounded px-1.5 py-0.2 text-[10px] font-medium sm:inline-block ${
                                  isDone ? 'bg-zinc-200/80 text-zinc-500' : meta.badge
                                }`}
                              >
                                {meta.label}
                              </span>
                              {item.isUnplanned && (
                                <span className="rounded bg-amber-100/90 px-1.5 py-0.2 text-[10px] font-medium text-amber-800">
                                  计划外
                                </span>
                              )}
                            </div>
                            {heightPx >= 76 && item.notes && (
                              <p
                                className={`mt-1 line-clamp-2 text-[11px] leading-snug ${
                                  isDone ? 'text-zinc-400' : meta.subtext
                                }`}
                              >
                                {item.notes}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Top-right Lock Icon for Fixed Schedules */}
                    {item.isFixed && (
                      <div
                        className={`absolute top-1.5 right-1.5 flex items-center justify-center rounded p-0.5 ${
                          isDone ? 'text-zinc-400' : meta.subtext
                        }`}
                        title="固定日程"
                      >
                        <Lock className="size-3" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
